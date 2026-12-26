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
    ]).then(([appMod, dbMod]) => {
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
      initAnalyticsSafely(app);
      dbInstance = dbMod.getDatabase(app);
      return { app, db: dbInstance, ...dbMod };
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
    ]).then(([appMod, authMod]) => {
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
      initAnalyticsSafely(app);
      authInstance = authMod.getAuth(app);
      return { auth: authInstance, ...authMod };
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
    return snap.exists() ? Number(snap.val()) || null : null;
  } catch {
    return null;
  }
}

async function bumpServerCatalogVersion() {
  if (!isLiveMode()) return null;
  const ver = Date.now();
  try {
    const sdk = await getFirebaseSDK();
    const { db, ref, set } = sdk;
    await set(ref(db, 'meta/catalogVersion'), ver);
    return ver;
  } catch {
    return ver;
  }
}

/**
 * Mengambil halaman katalog produk dari node datar `products_list`:
 * - Menggunakan `get()` (baca sekali), bukan `onValue()`.
 * - Pagination memakai `query(..., orderByKey(), limitToFirst(12))` + `startAfter(lastKey)`.
 * - Hasilnya di-cache di `localStorage` selama 15 menit + cek `meta/catalogVersion` (13 byte)
 *   agar produk baru dari Admin langsung tampil di perangkat pengguna lain.
 */
export async function fetchCatalogPage({ cursorKey = null, forceRefresh = false } = {}) {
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
        return {
          items: cached.items,
          lastKey: cached.lastKey,
          hasMore: cached.hasMore,
          fromCache: true,
          mode: currentMode
        };
      }
    }
  }

  // 2. Fallback Mode Demo jika firebase-config.js belum diisi
  if (!isLiveMode()) {
    const all = getDemoCatalogAll();
    const startIdx = cursorKey ? all.findIndex((item) => item.id === cursorKey) + 1 : 0;
    const page = all.slice(startIdx, startIdx + PAGE_SIZE);
    const existing = cursorKey && getCachedCatalog()?.items ? getCachedCatalog().items : [];
    const merged = cursorKey ? mergeUniqueById(existing, page) : page;
    const lastKey = page.length ? page[page.length - 1].id : cursorKey;
    const hasMore = startIdx + page.length < all.length;

    setCachedCatalog({ items: merged, lastKey, hasMore, mode: 'demo' });
    return { items: merged, lastKey, hasMore, fromCache: false, mode: 'demo' };
  }

  // 3. Baca sekali dengan get() + orderByKey() + limitToFirst(12)
  const sdk = await getFirebaseSDK();
  const { db, ref, query, orderByKey, limitToFirst, startAfter, get } = sdk;
  const listRef = ref(db, 'products_list');

  const q = cursorKey
    ? query(listRef, orderByKey(), startAfter(cursorKey), limitToFirst(PAGE_SIZE))
    : query(listRef, orderByKey(), limitToFirst(PAGE_SIZE));

  const snapshot = await withTimeout(
    get(q),
    8000,
    'Koneksi Realtime Database timeout. Pastikan Realtime Database sudah dibuat dan databaseURL di firebase-config.js sesuai region Anda.'
  );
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

  const existing = cursorKey && getCachedCatalog()?.items ? getCachedCatalog().items : [];
  const merged = cursorKey ? mergeUniqueById(existing, pageItems) : pageItems;
  const hasMore = pageItems.length === PAGE_SIZE;
  const serverVersion = await fetchServerCatalogVersion();

  setCachedCatalog({
    items: merged,
    lastKey: newLastKey,
    hasMore,
    mode: 'firebase',
    version: serverVersion || Date.now()
  });
  return { items: merged, lastKey: newLastKey, hasMore, fromCache: false, mode: 'firebase' };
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
  const snap = await get(ref(db, `products_detail/${productId}`));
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

/**
 * Tambah produk baru secara atomik ke `products_list/{id}` & `products_detail/{id}`
 * tanpa upload gambar ke Firebase Storage (URL gambar eksternal).
 */
export async function saveProductAtomic(productInput, existingId = null) {
  // Kunci terbalik (p-<invertedTs>-<rand>) agar produk baru selalu berada di urutan awal
  // saat query orderByKey() + limitToFirst(12) dan berada di atas 'prd-001' ('-' < 'r').
  const invertedTs = String(9999999999999 - Date.now()).padStart(13, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  const id = existingId || `p-${invertedTs}-${rand}`;
  const listItem = {
    id,
    n: productInput.n.trim(),
    p: Number(productInput.p),
    o: productInput.o === 'global' ? 'global' : 'lokal',
    c: productInput.c.trim(),
    img: productInput.img.trim(),
    cat: productInput.cat.trim(),
    etd: productInput.etd?.trim() || (productInput.o === 'global' ? '7–14 hari' : '2–4 hari')
  };

  const detailItem = {
    desc: productInput.desc.trim(),
    stock: Number(productInput.stock) || 0,
    spec: productInput.spec?.trim() || '-',
    updatedAt: Date.now()
  };

  if (!isLiveMode()) {
    saveDemoProduct(listItem, detailItem);
  } else {
    const sdk = await getFirebaseSDK();
    const { db, ref, update } = sdk;
    try {
      await withTimeout(
        update(ref(db), {
          [`products_list/${id}`]: listItem,
          [`products_detail/${id}`]: detailItem
        }),
        10000,
        'Koneksi ke Firebase RTDB timeout. Periksa databaseURL dan koneksi internet Anda.'
      );
    } catch (err) {
      throw normalizeDatabaseError(err);
    }
  }

  detailMemoryCache.set(id, detailItem);
  try {
    const ss = JSON.parse(sessionStorage.getItem(DETAIL_SESSION_KEY) || '{}');
    ss[id] = detailItem;
    sessionStorage.setItem(DETAIL_SESSION_KEY, JSON.stringify(ss));
  } catch {
    // ignore
  }
  const newVer = await bumpServerCatalogVersion();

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
      version: newVer || Date.now()
    });
  }

  return listItem;
}

export async function removeProductAtomic(productId) {
  if (!isLiveMode()) {
    deleteDemoProduct(productId);
  } else {
    const sdk = await getFirebaseSDK();
    const { db, ref, update } = sdk;
    try {
      await update(ref(db), {
        [`products_list/${productId}`]: null,
        [`products_detail/${productId}`]: null
      });
    } catch (err) {
      throw normalizeDatabaseError(err);
    }
  }

  detailMemoryCache.delete(productId);
  const newVer = await bumpServerCatalogVersion();
  const currentMode = isLiveMode() ? 'firebase' : 'demo';
  const cached = getCachedCatalog();
  if (cached && cached.mode === currentMode) {
    const items = cached.items.filter((item) => item.id !== productId);
    setCachedCatalog({
      items,
      lastKey: cached.lastKey,
      hasMore: cached.hasMore,
      mode: currentMode,
      version: newVer || Date.now()
    });
  }
}

/**
 * Mengisi 14 produk contoh ke Firebase Realtime Database dalam 1 panggilan update() atomik.
 */
export async function seedSampleCatalogToFirebase() {
  if (!isLiveMode()) {
    clearCachedCatalog();
    return { count: SAMPLE_PRODUCTS_LIST.length, mode: 'demo' };
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, update } = sdk;
  const updates = {};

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
  clearCachedCatalog();
  await bumpServerCatalogVersion();
  return { count: SAMPLE_PRODUCTS_LIST.length, mode: 'firebase' };
}

function normalizeDatabaseError(err) {
  const msg = String(err?.message || err || '');
  if (msg.toLowerCase().includes('permission_denied') || msg.toLowerCase().includes('permission denied')) {
    return new Error(
      'Izin ditolak Firebase (PERMISSION_DENIED). Pastikan isi terbaru database.rules.json sudah Anda Publish di Firebase Console -> Realtime Database -> Rules.'
    );
  }
  return err instanceof Error ? err : new Error(msg);
}

/**
 * Mengirim pesanan ke node datar `orders/{orderId}`.
 */
export async function submitOrder(payload) {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const orderId = `ORD-${Date.now()}-${rand}`;

  const orderData = {
    id: orderId,
    uid: payload.uid || 'guest',
    name: payload.name.trim(),
    phone: payload.phone.trim(),
    addr: payload.addr.trim(),
    pay: payload.pay,
    note: (payload.note || '').trim(),
    items: payload.items.map((it) => ({
      id: it.id,
      n: it.n,
      qty: Number(it.qty),
      p: Number(it.p),
      o: it.o === 'global' ? 'global' : 'lokal'
    })),
    total: Number(payload.total),
    status: 'Menunggu',
    ts: Date.now()
  };

  if (!isLiveMode()) {
    saveDemoOrder(orderData);
    return orderData;
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, set } = sdk;
  await set(ref(db, `orders/${orderId}`), orderData);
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
        list.push(child.val());
      });
    }
    list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    onOrders(list);
  };

  onValue(ordersQuery, handler, (err) => {
    if (onError) onError(err);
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
  if (!isLiveMode()) {
    const found = getDemoOrders().find((o) => o.id === orderId) || null;
    onOrder(found);
    return () => {};
  }

  const sdk = await getFirebaseSDK();
  const { db, ref, onValue, off } = sdk;
  const orderRef = ref(db, `orders/${orderId}`);

  const handler = (snapshot) => {
    onOrder(snapshot.exists() ? snapshot.val() : null);
  };

  onValue(orderRef, handler, (err) => {
    if (onError) onError(err);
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
  const snap = await get(ref(db, `users/${uid}/profile`));
  const profile = snap.exists() ? snap.val() : null;
  if (profile) setCachedUserProfile(uid, profile);
  return profile;
}

export async function saveUserProfile(uid, profileInput) {
  if (!uid) return null;
  const profile = {
    name: (profileInput.name || '').trim(),
    phone: (profileInput.phone || '').trim(),
    addr: (profileInput.addr || '').trim(),
    updatedAt: Date.now()
  };

  if (isLiveMode()) {
    const sdk = await getFirebaseSDK();
    const { db, ref, set } = sdk;
    await set(ref(db, `users/${uid}/profile`), profile);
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
  const snap = await get(q);
  const list = [];
  if (snap.exists()) {
    snap.forEach((child) => {
      list.push(child.val());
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
    const snap = await get(ref(db, `admins/${user.uid}`));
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
