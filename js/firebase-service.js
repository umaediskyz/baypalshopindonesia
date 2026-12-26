import { firebaseConfig, isConfiguredAdmin, isFirebaseConfigured } from '../firebase-config.js';
import {
  PAGE_SIZE,
  SAMPLE_PRODUCTS_DETAIL,
  SAMPLE_PRODUCTS_LIST,
  clearCachedCatalog,
  deleteDemoProduct,
  getCachedCatalog,
  getCachedUserProfile,
  getDemoCatalogAll,
  getDemoOrders,
  getDemoProductDetail,
  saveDemoOrder,
  saveDemoProduct,
  setCachedCatalog,
  setCachedUserProfile,
  updateDemoOrderStatus
} from './store.js';

const SDK_BASE = 'https://www.gstatic.com/firebasejs/11.6.0';
const DETAIL_SESSION_KEY = 'baypall_detail_session_v1';

let sdkPromise = null;
let authSdkPromise = null;
let dbInstance = null;
let authInstance = null;
let analyticsInitialized = false;

// Cache in-memory untuk detail produk agar tidak memanggil get() berulang
const detailMemoryCache = new Map();
let lastKnownCatalogVersion = null;

export function getLastKnownCatalogVersion() {
  return lastKnownCatalogVersion;
}

export function clearDetailCache(productId = null) {
  if (productId) {
    detailMemoryCache.delete(productId);
    try {
      const ss = JSON.parse(sessionStorage.getItem(DETAIL_SESSION_KEY) || '{}');
      if (Object.prototype.hasOwnProperty.call(ss, productId)) {
        delete ss[productId];
        sessionStorage.setItem(DETAIL_SESSION_KEY, JSON.stringify(ss));
      }
    } catch {
      // ignore
    }
    return;
  }

  detailMemoryCache.clear();
  try {
    sessionStorage.removeItem(DETAIL_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function isValidOrderId(orderId) {
  if (typeof orderId !== 'string') return false;
  const clean = orderId.trim();
  if (clean.length < 4 || clean.length > 64) return false;
  return !/[.#$[\]/\u0000-\u001F\u007F]/.test(clean);
}

function initAnalyticsSafely(app) {
  if (analyticsInitialized || !firebaseConfig.measurementId) return;
  analyticsInitialized = true;
  import(`${SDK_BASE}/firebase-analytics.js`)
    .then(async (analyticsMod) => {
      if (await analyticsMod.isSupported()) {
        analyticsMod.getAnalytics(app);
      }
    })
    .catch(() => {
      // Abaikan jika Analytics diblokir oleh ekstensi/adblocker
    });
}

async function getFirebaseSDK() {
  if (!isFirebaseConfigured()) return null;
  if (!sdkPromise) {
    sdkPromise = Promise.all([
      import(`${SDK_BASE}/firebase-app.js`),
      import(`${SDK_BASE}/firebase-database.js`)
    ])
      .then(([appMod, dbMod]) => {
        const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
        initAnalyticsSafely(app);
        dbInstance = dbMod.getDatabase(app, firebaseConfig.databaseURL);
        return { app, db: dbInstance, ...dbMod };
      })
      .catch((err) => {
        // Reset promise agar percobaan ulang berikutnya bisa berjalan normal
        sdkPromise = null;
        throw err;
      });
  }
  return sdkPromise;
}

async function getAuthSDK() {
  if (!isFirebaseConfigured()) return null;
  if (!authSdkPromise) {
    authSdkPromise = Promise.all([
      import(`${SDK_BASE}/firebase-app.js`),
      import(`${SDK_BASE}/firebase-auth.js`)
    ])
      .then(([appMod, authMod]) => {
        const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
        initAnalyticsSafely(app);
        authInstance = authMod.getAuth(app);
        return { auth: authInstance, ...authMod };
      })
      .catch((err) => {
        authSdkPromise = null;
        throw err;
      });
  }
  return authSdkPromise;
}

export function isLiveMode() {
  return isFirebaseConfigured();
}

async function fetchServerCatalogVersion() {
  if (!isLiveMode()) return null;
  try {
    const sdk = await getFirebaseSDK();
    const { db, ref, get } = sdk;
    const snap = await withTimeout(get(ref(db, 'meta/catalogVersion')), 3500, 'Timeout version');
    const ver = snap.exists() ? Number(snap.val()) || null : null;
    if (ver && (!lastKnownCatalogVersion || ver > lastKnownCatalogVersion)) {
      lastKnownCatalogVersion = ver;
    }
    return ver;
  } catch {
    return null;
  }
}

/**
 * Listener Real-Time sangat ringan (~13 byte) pada `meta/catalogVersion`.
 * Memicu sinkronisasi katalog otomatis saat Admin menambah/mengedit/menghapus produk
 * tanpa mengunduh ulang seluruh node `products_list`.
 */
export async function subscribeCatalogVersion(onVersion, onError) {
  if (!isLiveMode()) {
    return () => {};
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, onValue, off } = sdk;
  const verRef = ref(db, 'meta/catalogVersion');

  const handler = (snapshot) => {
    const ver = snapshot.exists() ? Number(snapshot.val()) || null : null;
    if (ver && typeof onVersion === 'function') {
      onVersion(ver);
    }
  };

  onValue(verRef, handler, (err) => {
    if (onError) onError(normalizeDatabaseError(err));
  });

  return () => {
    off(verRef, 'value', handler);
  };
}

/**
 * Mengambil halaman katalog produk dari node datar `products_list`:
 * - Menggunakan `get()` (baca sekali), bukan `onValue()`.
 * - Pagination memakai `query(..., orderByKey(), limitToFirst(12))` + `startAfter(lastKey)`.
 * - Hasilnya di-cache di `localStorage` selama 15 menit + cek `meta/catalogVersion` (13 byte)
 *   agar produk baru dari Admin langsung tampil di perangkat pengguna lain.
 */
export async function fetchCatalogPage({ cursorKey = null, forceRefresh = false, existingItems = null } = {}) {
  const currentMode = isLiveMode() ? 'firebase' : 'demo';

  // 1. Cek cache lokal untuk load awal dengan mode yang sama
  if (!cursorKey && !forceRefresh) {
    const cached = getCachedCatalog();
    if (cached && cached.mode === currentMode) {
      let stale = false;
      // Cek versi katalog (~13 byte) bila cache berumur > 10 detik
      if (currentMode === 'firebase' && Date.now() - cached.cachedAt > 10000) {
        const serverVer = await fetchServerCatalogVersion();
        if (serverVer && (!cached.version || serverVer > cached.version)) {
          stale = true;
        }
      }
      if (!stale) {
        if (cached.version) lastKnownCatalogVersion = cached.version;
        return {
          items: cached.items,
          lastKey: cached.lastKey,
          hasMore: cached.hasMore,
          fromCache: true,
          mode: currentMode,
          version: cached.version || null
        };
      }
      clearDetailCache();
    }
  } else if (!cursorKey && forceRefresh) {
    clearDetailCache();
  }

  // 2. Fallback Mode Demo jika firebase-config.js belum diisi
  if (!isLiveMode()) {
    const all = getDemoCatalogAll();
    const startIdx = cursorKey ? all.findIndex((item) => item.id === cursorKey) + 1 : 0;
    const page = all.slice(startIdx, startIdx + PAGE_SIZE);
    const existing = cursorKey
      ? Array.isArray(existingItems)
        ? existingItems
        : getCachedCatalog()?.items || []
      : [];
    const merged = cursorKey ? mergeUniqueById(existing, page) : page;
    const lastKey = page.length ? page[page.length - 1].id : cursorKey;
    const hasMore = startIdx + page.length < all.length;

    setCachedCatalog({ items: merged, lastKey, hasMore, mode: 'demo', version: Date.now() });
    return { items: merged, lastKey, hasMore, fromCache: false, mode: 'demo', version: Date.now() };
  }

  // 3. Baca sekali dengan get() + orderByKey() + limitToFirst(12)
  const sdk = await getFirebaseSDK();
  const { db, ref, query, orderByKey, limitToFirst, startAfter, get } = sdk;
  const listRef = ref(db, 'products_list');

  const q = cursorKey
    ? query(listRef, orderByKey(), startAfter(cursorKey), limitToFirst(PAGE_SIZE))
    : query(listRef, orderByKey(), limitToFirst(PAGE_SIZE));

  let snapshot;
  try {
    snapshot = await withTimeout(
      get(q),
      8000,
      'Koneksi Realtime Database timeout. Pastikan Realtime Database sudah dibuat dan databaseURL di firebase-config.js sesuai region Anda.'
    );
  } catch (err) {
    throw normalizeDatabaseError(err);
  }
  const pageItems = [];
  let newLastKey = cursorKey;

  if (snapshot.exists()) {
    snapshot.forEach((child) => {
      const val = child.val();
      if (val && typeof val === 'object') {
        pageItems.push({ ...val, id: val.id || child.key });
        newLastKey = child.key;
      }
    });
  }

  const existing = cursorKey
    ? Array.isArray(existingItems)
      ? existingItems
      : getCachedCatalog()?.items || []
    : [];
  const merged = cursorKey ? mergeUniqueById(existing, pageItems) : pageItems;
  const hasMore = pageItems.length === PAGE_SIZE;
  const serverVersion = await fetchServerCatalogVersion();
  const finalVersion = serverVersion || lastKnownCatalogVersion || Date.now();
  lastKnownCatalogVersion = finalVersion;

  setCachedCatalog({
    items: merged,
    lastKey: newLastKey,
    hasMore,
    mode: 'firebase',
    version: finalVersion
  });
  return { items: merged, lastKey: newLastKey, hasMore, fromCache: false, mode: 'firebase', version: finalVersion };
}

function withTimeout(promise, ms, message) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    })
  ]);
}

function mergeUniqueById(existing, incoming) {
  const map = new Map();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

/**
 * Lazy-load detail produk (`products_detail/{id}`) hanya saat user membuka modal detail.
 * Disimpan di memori & sessionStorage agar klik berulang tidak membaca database lagi.
 */
export async function fetchProductDetail(productId) {
  if (!productId || typeof productId !== 'string') {
    throw new Error('ID produk tidak valid.');
  }
  if (detailMemoryCache.has(productId)) {
    return detailMemoryCache.get(productId);
  }

  try {
    const ss = JSON.parse(sessionStorage.getItem(DETAIL_SESSION_KEY) || '{}');
    if (ss[productId]) {
      detailMemoryCache.set(productId, ss[productId]);
      return ss[productId];
    }
  } catch {
    // ignore
  }

  if (!isLiveMode()) {
    const detail = getDemoProductDetail(productId);
    detailMemoryCache.set(productId, detail);
    return detail;
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, get } = sdk;
  let snap;
  try {
    snap = await withTimeout(
      get(ref(db, `products_detail/${productId}`)),
      8000,
      'Koneksi ke Firebase RTDB timeout saat memuat detail produk.'
    );
  } catch (err) {
    throw normalizeDatabaseError(err);
  }
  const detail = snap.exists()
    ? snap.val()
    : { desc: 'Belum ada deskripsi tambahan untuk produk ini.', stock: 0, spec: '-' };

  detailMemoryCache.set(productId, detail);
  try {
    const ss = JSON.parse(sessionStorage.getItem(DETAIL_SESSION_KEY) || '{}');
    ss[productId] = detail;
    sessionStorage.setItem(DETAIL_SESSION_KEY, JSON.stringify(ss));
  } catch {
    // ignore
  }
  return detail;
}

function validateProductFields(listItem, detailItem) {
  if (listItem.n.length < 2 || listItem.n.length > 120) {
    throw new Error('Nama produk harus antara 2 hingga 120 karakter.');
  }
  if (!Number.isFinite(listItem.p) || listItem.p < 0 || listItem.p > 1000000000) {
    throw new Error('Harga produk harus berada di antara 0 hingga 1.000.000.000.');
  }
  if (listItem.c.length < 2 || listItem.c.length > 48) {
    throw new Error('Negara asal harus antara 2 hingga 48 karakter.');
  }
  if (listItem.cat.length < 2 || listItem.cat.length > 40) {
    throw new Error('Kategori produk harus antara 2 hingga 40 karakter.');
  }
  if (
    (!listItem.img.startsWith('https://') && !listItem.img.startsWith('http://')) ||
    listItem.img.length > 1500
  ) {
    throw new Error('URL gambar harus diawali https:// atau http:// (maks. 1500 karakter).');
  }
  if (listItem.etd.length > 32) {
    throw new Error('Estimasi kirim maksimal 32 karakter.');
  }
  if (!Number.isFinite(detailItem.stock) || detailItem.stock < 0 || detailItem.stock > 999999) {
    throw new Error('Stok produk harus berada di antara 0 hingga 999.999.');
  }
  if (detailItem.desc.length > 2000) {
    throw new Error('Deskripsi produk maksimal 2000 karakter.');
  }
  if (detailItem.spec.length > 500) {
    throw new Error('Spesifikasi produk maksimal 500 karakter.');
  }
}

/**
 * Tambah produk baru secara atomik ke `products_list/{id}`, `products_detail/{id}`,
 * dan `meta/catalogVersion` tanpa upload gambar ke Firebase Storage (URL gambar eksternal).
 */
export async function saveProductAtomic(productInput, existingId = null) {
  // Kunci terbalik (p-<invertedTs>-<rand>) agar produk baru selalu berada di urutan awal
  // saat query orderByKey() + limitToFirst(12) dan berada di atas 'prd-001' ('-' < 'r').
  const now = Date.now();
  const invertedTs = String(9999999999999 - now).padStart(13, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  const id = existingId || `p-${invertedTs}-${rand}`;
  const listItem = {
    id,
    n: String(productInput.n || '').trim(),
    p: Number(productInput.p),
    o: productInput.o === 'global' ? 'global' : 'lokal',
    c: String(productInput.c || '').trim(),
    img: String(productInput.img || '').trim(),
    cat: String(productInput.cat || '').trim(),
    etd: String(productInput.etd || '').trim() || (productInput.o === 'global' ? '7–14 hari' : '2–4 hari')
  };

  const detailItem = {
    desc: String(productInput.desc || '').trim(),
    stock: Number(productInput.stock) || 0,
    spec: String(productInput.spec || '').trim() || '-',
    updatedAt: now
  };

  validateProductFields(listItem, detailItem);

  const newVer = Math.max(now, (lastKnownCatalogVersion || 0) + 1);

  if (!isLiveMode()) {
    saveDemoProduct(listItem, detailItem);
  } else {
    const sdk = await getFirebaseSDK();
    const { db, ref, update } = sdk;
    try {
      await withTimeout(
        update(ref(db), {
          [`products_list/${id}`]: listItem,
          [`products_detail/${id}`]: detailItem,
          'meta/catalogVersion': newVer
        }),
        10000,
        'Koneksi ke Firebase RTDB timeout. Periksa databaseURL dan koneksi internet Anda.'
      );
    } catch (err) {
      throw normalizeDatabaseError(err);
    }
  }

  lastKnownCatalogVersion = newVer;
  detailMemoryCache.set(id, detailItem);
  try {
    const ss = JSON.parse(sessionStorage.getItem(DETAIL_SESSION_KEY) || '{}');
    ss[id] = detailItem;
    sessionStorage.setItem(DETAIL_SESSION_KEY, JSON.stringify(ss));
  } catch {
    // ignore
  }

  // Perbarui cache lokal langsung agar tidak perlu read ulang dari Firebase
  const currentMode = isLiveMode() ? 'firebase' : 'demo';
  const cached = getCachedCatalog();
  if (cached && cached.mode === currentMode) {
    const items = existingId
      ? cached.items.map((item) => (item.id === id ? listItem : item))
      : mergeUniqueById([listItem], cached.items);
    setCachedCatalog({
      items,
      lastKey: cached.lastKey || id,
      hasMore: cached.hasMore,
      mode: currentMode,
      version: newVer
    });
  }

  return listItem;
}

export async function removeProductAtomic(productId) {
  const newVer = Math.max(Date.now(), (lastKnownCatalogVersion || 0) + 1);

  if (!isLiveMode()) {
    deleteDemoProduct(productId);
  } else {
    const sdk = await getFirebaseSDK();
    const { db, ref, update } = sdk;
    try {
      await withTimeout(
        update(ref(db), {
          [`products_list/${productId}`]: null,
          [`products_detail/${productId}`]: null,
          'meta/catalogVersion': newVer
        }),
        10000,
        'Koneksi ke Firebase RTDB timeout saat menghapus produk.'
      );
    } catch (err) {
      throw normalizeDatabaseError(err);
    }
  }

  lastKnownCatalogVersion = newVer;
  clearDetailCache(productId);

  const currentMode = isLiveMode() ? 'firebase' : 'demo';
  const cached = getCachedCatalog();
  if (cached && cached.mode === currentMode) {
    const items = cached.items.filter((item) => item.id !== productId);
    setCachedCatalog({
      items,
      lastKey: cached.lastKey,
      hasMore: cached.hasMore,
      mode: currentMode,
      version: newVer
    });
  }
}

/**
 * Mengisi 14 produk contoh ke Firebase Realtime Database dalam 1 panggilan update() atomik.
 */
export async function seedSampleCatalogToFirebase() {
  if (!isLiveMode()) {
    clearCachedCatalog();
    clearDetailCache();
    return { count: SAMPLE_PRODUCTS_LIST.length, mode: 'demo' };
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, update } = sdk;
  const newVer = Math.max(Date.now(), (lastKnownCatalogVersion || 0) + 1);
  const updates = {
    'meta/catalogVersion': newVer
  };

  for (const item of SAMPLE_PRODUCTS_LIST) {
    updates[`products_list/${item.id}`] = item;
    if (SAMPLE_PRODUCTS_DETAIL[item.id]) {
      updates[`products_detail/${item.id}`] = SAMPLE_PRODUCTS_DETAIL[item.id];
    }
  }

  try {
    await withTimeout(
      update(ref(db), updates),
      10000,
      'Koneksi ke Firebase RTDB timeout. Periksa databaseURL dan koneksi internet Anda.'
    );
  } catch (err) {
    throw normalizeDatabaseError(err);
  }
  lastKnownCatalogVersion = newVer;
  clearCachedCatalog();
  clearDetailCache();
  return { count: SAMPLE_PRODUCTS_LIST.length, mode: 'firebase' };
}

function normalizeDatabaseError(err) {
  const msg = String(err?.message || err || '');
  const lower = msg.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('permission denied')) {
    return new Error(
      'Izin ditolak Firebase (PERMISSION_DENIED). Pastikan akun Anda memiliki akses dan isi terbaru database.rules.json sudah di-Publish di Firebase Console -> Realtime Database -> Rules.'
    );
  }
  if (lower.includes('network') || lower.includes('disconnected')) {
    return new Error('Koneksi jaringan ke Firebase terputus. Periksa koneksi internet Anda lalu coba lagi.');
  }
  return err instanceof Error ? err : new Error(msg);
}

/**
 * Mengirim pesanan ke node datar `orders/{orderId}`.
 */
export async function submitOrder(payload) {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const orderId = `ORD-${Date.now()}-${rand}`;

  const cleanName = String(payload.name || '').trim();
  const cleanPhone = String(payload.phone || '').trim();
  const cleanAddr = String(payload.addr || '').trim();
  const cleanPay = String(payload.pay || 'QRIS / E-Wallet').trim().slice(0, 40);
  const cleanNote = String(payload.note || '').trim().slice(0, 200);

  if (cleanName.length < 2 || cleanName.length > 100) {
    throw new Error('Nama penerima harus antara 2 hingga 100 karakter.');
  }
  if (cleanPhone.length < 6 || cleanPhone.length > 25) {
    throw new Error('Nomor telepon harus antara 6 hingga 25 karakter.');
  }
  if (cleanAddr.length < 5 || cleanAddr.length > 350) {
    throw new Error('Alamat pengiriman harus antara 5 hingga 350 karakter.');
  }
  if (!Array.isArray(payload.items) || !payload.items.length) {
    throw new Error('Keranjang belanja masih kosong.');
  }

  const orderData = {
    id: orderId,
    uid: String(payload.uid || 'guest').slice(0, 128),
    name: cleanName,
    phone: cleanPhone,
    addr: cleanAddr,
    pay: cleanPay,
    note: cleanNote,
    items: payload.items.map((it) => ({
      id: String(it.id || '').slice(0, 64),
      n: String(it.n || '').slice(0, 120),
      qty: Math.max(1, Math.min(999, Number(it.qty) || 1)),
      p: Math.max(0, Number(it.p) || 0),
      o: it.o === 'global' ? 'global' : 'lokal'
    })),
    total: Math.max(0, Number(payload.total) || 0),
    status: 'Menunggu',
    ts: Date.now()
  };

  if (!isLiveMode()) {
    saveDemoOrder(orderData);
    return orderData;
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, set } = sdk;
  try {
    await withTimeout(
      set(ref(db, `orders/${orderId}`), orderData),
      10000,
      'Koneksi ke Firebase RTDB timeout saat mengirim pesanan. Periksa koneksi internet Anda.'
    );
  } catch (err) {
    throw normalizeDatabaseError(err);
  }
  return orderData;
}

/**
 * Listener Real-Time (onValue) KHUSUS untuk Panel Admin (dibatasi 30 pesanan terakhir).
 * Mengembalikan fungsi cleanup yang memanggil off() saat halaman/tab ditinggalkan.
 */
export async function subscribeAdminOrders(onOrders, onError) {
  if (!isLiveMode()) {
    onOrders(getDemoOrders());
    return () => {};
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, query, orderByChild, limitToLast, onValue, off } = sdk;
  const ordersQuery = query(ref(db, 'orders'), orderByChild('ts'), limitToLast(30));

  const handler = (snapshot) => {
    const list = [];
    if (snapshot.exists()) {
      snapshot.forEach((child) => {
        const val = child.val();
        if (val && typeof val === 'object') {
          list.push(val);
        }
      });
    }
    list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    onOrders(list);
  };

  onValue(ordersQuery, handler, (err) => {
    if (onError) onError(normalizeDatabaseError(err));
  });

  return () => {
    off(ordersQuery, 'value', handler);
  };
}

/**
 * Listener Real-Time (onValue) KHUSUS untuk 1 ID pesanan di tab Lacak Pesanan.
 * Wajib di-unsubscribe dengan off() saat tab ditinggalkan.
 */
export async function subscribeSingleOrder(orderId, onOrder, onError) {
  const cleanId = String(orderId || '').trim();
  if (!isValidOrderId(cleanId)) {
    throw new Error('Format ID pesanan tidak valid (tidak boleh mengandung . # $ [ ] /).');
  }

  if (!isLiveMode()) {
    const found = getDemoOrders().find((o) => o.id === cleanId) || null;
    onOrder(found);
    return () => {};
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, onValue, off } = sdk;
  const orderRef = ref(db, `orders/${cleanId}`);

  const handler = (snapshot) => {
    onOrder(snapshot.exists() ? snapshot.val() : null);
  };

  onValue(orderRef, handler, (err) => {
    if (onError) onError(normalizeDatabaseError(err));
  });

  return () => {
    off(orderRef, 'value', handler);
  };
}

export async function updateOrderStatus(orderId, status) {
  if (!isLiveMode()) {
    return updateDemoOrderStatus(orderId, status);
  }
  const sdk = await getFirebaseSDK();
  const { db, ref, update } = sdk;
  try {
    await withTimeout(
      update(ref(db, `orders/${orderId}`), { status }),
      8000,
      'Koneksi ke Firebase RTDB timeout saat memperbarui status pesanan.'
    );
  } catch (err) {
    throw normalizeDatabaseError(err);
  }
  return null;
}

/* ==========================================================================
   Firebase Authentication & Profil Akun Hemat Kuota
   ========================================================================== */
export function translateAuthError(error) {
  const code = error?.code || '';
  const map = {
    'auth/invalid-email': 'Format email tidak valid.',
    'auth/user-disabled': 'Akun ini telah dinonaktifkan.',
    'auth/user-not-found': 'Akun dengan email tersebut belum terdaftar.',
    'auth/wrong-password': 'Kata sandi salah.',
    'auth/invalid-credential': 'Email atau kata sandi salah.',
    'auth/email-already-in-use': 'Email ini sudah terdaftar. Silakan masuk.',
    'auth/weak-password': 'Kata sandi terlalu lemah (minimal 6 karakter).',
    'auth/too-many-requests': 'Terlalu banyak percobaan. Coba beberapa saat lagi.',
    'auth/popup-closed-by-user': 'Login Google dibatalkan.',
    'auth/operation-not-allowed':
      'Metode login ini belum diaktifkan di Firebase Console (Authentication -> Sign-in method).',
    'auth/unauthorized-domain':
      'Domain belum diizinkan. Tambahkan domain (mis. localhost) di Firebase Console -> Authentication -> Settings -> Authorized domains.'
  };
  return map[code] || error?.message || 'Terjadi kesalahan autentikasi.';
}

export async function observeAuthState(callback) {
  if (!isLiveMode()) {
    callback(null);
    return () => {};
  }
  const sdk = await getAuthSDK();
  return sdk.onAuthStateChanged(sdk.auth, (user) => {
    callback(
      user
        ? {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || user.email?.split('@')[0] || 'Pengguna Baypall',
            photoURL: user.photoURL || '',
            emailVerified: Boolean(user.emailVerified),
            providerId: user.providerData?.[0]?.providerId || 'password'
          }
        : null
    );
  });
}

export async function signUpWithEmail({ name, email, password }) {
  const sdk = await getAuthSDK();
  if (!sdk) throw new Error('Firebase belum dikonfigurasi.');

  const cred = await sdk.createUserWithEmailAndPassword(sdk.auth, email.trim(), password);
  const cleanName = name.trim();
  if (cleanName) {
    await sdk.updateProfile(cred.user, { displayName: cleanName });
  }

  // Simpan profil dasar ke RTDB & cache lokal
  await saveUserProfile(cred.user.uid, { name: cleanName, phone: '', addr: '' });

  // Kirim email verifikasi (non-blocking)
  sdk.sendEmailVerification(cred.user).catch(() => {});
  return cred.user;
}

export async function signInWithEmail({ email, password }) {
  const sdk = await getAuthSDK();
  if (!sdk) throw new Error('Firebase belum dikonfigurasi.');
  const cred = await sdk.signInWithEmailAndPassword(sdk.auth, email.trim(), password);
  return cred.user;
}

export async function signInWithGoogle() {
  const sdk = await getAuthSDK();
  if (!sdk) throw new Error('Firebase belum dikonfigurasi.');
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await sdk.signInWithPopup(sdk.auth, provider);
  return cred.user;
}

export async function sendResetPassword(email) {
  const sdk = await getAuthSDK();
  if (!sdk) throw new Error('Firebase belum dikonfigurasi.');
  await sdk.sendPasswordResetEmail(sdk.auth, email.trim());
}

export async function resendVerificationEmail() {
  const sdk = await getAuthSDK();
  if (!sdk?.auth?.currentUser) throw new Error('Anda belum masuk.');
  await sdk.sendEmailVerification(sdk.auth.currentUser);
}

export async function signOutUser() {
  const sdk = await getAuthSDK();
  if (!sdk) return;
  await sdk.signOut(sdk.auth);
}

/**
 * Mengambil profil pengiriman pengguna sekali (get) dengan cache localStorage.
 */
export async function fetchUserProfile(uid, { forceRefresh = false } = {}) {
  if (!uid) return null;
  if (!forceRefresh) {
    const cached = getCachedUserProfile(uid);
    if (cached) return cached;
  }

  if (!isLiveMode()) return null;
  const sdk = await getFirebaseSDK();
  const { db, ref, get } = sdk;
  let snap;
  try {
    snap = await withTimeout(
      get(ref(db, `users/${uid}/profile`)),
      8000,
      'Koneksi ke Firebase RTDB timeout saat memuat profil.'
    );
  } catch (err) {
    throw normalizeDatabaseError(err);
  }
  const profile = snap.exists() ? snap.val() : null;
  if (profile) setCachedUserProfile(uid, profile);
  return profile;
}

export async function saveUserProfile(uid, profileInput) {
  if (!uid) return null;
  const cleanName = String(profileInput.name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 100) {
    throw new Error('Nama lengkap harus antara 2 hingga 100 karakter.');
  }
  const profile = {
    name: cleanName,
    phone: String(profileInput.phone || '').trim().slice(0, 25),
    addr: String(profileInput.addr || '').trim().slice(0, 350),
    updatedAt: Date.now()
  };

  if (isLiveMode()) {
    const sdk = await getFirebaseSDK();
    const { db, ref, set } = sdk;
    try {
      await withTimeout(
        set(ref(db, `users/${uid}/profile`), profile),
        8000,
        'Koneksi ke Firebase RTDB timeout saat menyimpan profil.'
      );
    } catch (err) {
      throw normalizeDatabaseError(err);
    }
  }
  setCachedUserProfile(uid, profile);
  return profile;
}

/**
 * Mengambil maksimal 15 pesanan milik akun saat ini (sekali baca via get).
 */
export async function fetchMyAccountOrders(uid) {
  if (!uid || !isLiveMode()) return [];
  const sdk = await getFirebaseSDK();
  const { db, ref, query, orderByChild, equalTo, limitToLast, get } = sdk;
  const q = query(ref(db, 'orders'), orderByChild('uid'), equalTo(uid), limitToLast(15));
  let snap;
  try {
    snap = await withTimeout(
      get(q),
      8000,
      'Koneksi ke Firebase RTDB timeout saat memuat riwayat pesanan.'
    );
  } catch (err) {
    throw normalizeDatabaseError(err);
  }
  const list = [];
  if (snap.exists()) {
    snap.forEach((child) => {
      const val = child.val();
      if (val && typeof val === 'object') {
        list.push(val);
      }
    });
  }
  list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return list;
}

/**
 * Mengecek apakah user berhak melihat & mengakses fitur Admin.
 * 1. Cek ADMIN_EMAILS / ADMIN_UIDS di firebase-config.js (0 RTDB reads)
 * 2. Jika belum terdaftar di config, cek /admins/{uid} sekali & cache di sessionStorage.
 */
export async function checkUserAdminAccess(user) {
  if (!user) return false;
  if (isConfiguredAdmin(user)) return true;
  if (!isLiveMode() || !user.uid) return false;

  const cacheKey = `baypall_admin_role_${user.uid}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached === '1') return true;
    if (cached === '0') return false;
  } catch {
    // ignore
  }

  try {
    const sdk = await getFirebaseSDK();
    const { db, ref, get } = sdk;
    const snap = await withTimeout(get(ref(db, `admins/${user.uid}`)), 5000, 'Timeout admin check');
    const allowed = snap.exists() && snap.val() === true;
    try {
      sessionStorage.setItem(cacheKey, allowed ? '1' : '0');
    } catch {
      // ignore
    }
    return allowed;
  } catch {
    return false;
  }
}
