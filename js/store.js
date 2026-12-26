export const CACHE_TTL_MS = 15 * 60 * 1000; // 15 menit TTL untuk hemat kuota read Firebase
export const PAGE_SIZE = 12;

const CART_KEY = 'baypall_cart_v1';
const PRODUCTS_CACHE_KEY = 'baypall_products_cache_v1';
const MY_ORDERS_KEY = 'baypall_my_orders_v1';
const DEMO_PRODUCTS_KEY = 'baypall_demo_products_v1';
const DEMO_DETAILS_KEY = 'baypall_demo_details_v1';
const DEMO_ORDERS_KEY = 'baypall_demo_orders_v1';
const USER_PROFILE_PREFIX = 'baypall_user_profile_v1_';
const WISHLIST_KEY = 'bayshop_wishlist_v1';
const PREF_PAY_KEY = 'bayshop_pref_payment_v1';
const READ_NOTIF_KEY = 'bayshop_read_notif_v1';

/**
 * 14 produk contoh (campuran Lokal & Luar Negeri) untuk Demo Mode
 * sekaligus bahan seed awal ke Firebase (menguji pagination 12 item + 2 item).
 */
export const SAMPLE_PRODUCTS_LIST = [
  {
    id: 'prd-001',
    n: 'Kopi Arabika Gayo Single Origin 250g',
    p: 89000,
    o: 'lokal',
    c: 'Indonesia',
    img: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=640&q=80',
    cat: 'Kuliner',
    etd: '2–3 hari'
  },
  {
    id: 'prd-002',
    n: 'Keychron K2 Pro Mechanical Keyboard Wireless',
    p: 1450000,
    o: 'global',
    c: 'Taiwan',
    img: 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=640&q=80',
    cat: 'Elektronik',
    etd: '7–12 hari'
  },
  {
    id: 'prd-003',
    n: 'Tas Selempang Kulit Sapi Asli Garut',
    p: 365000,
    o: 'lokal',
    c: 'Indonesia',
    img: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=640&q=80',
    cat: 'Fashion',
    etd: '2–4 hari'
  },
  {
    id: 'prd-004',
    n: 'Centella Soothing Ampoule Serum 55ml',
    p: 245000,
    o: 'global',
    c: 'Korea Selatan',
    img: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=640&q=80',
    cat: 'Kecantikan',
    etd: '6–10 hari'
  },
  {
    id: 'prd-005',
    n: 'Lampu Meja Anyaman Rotan Cirebon',
    p: 210000,
    o: 'lokal',
    c: 'Indonesia',
    img: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=640&q=80',
    cat: 'Rumah Tangga',
    etd: '3–5 hari'
  },
  {
    id: 'prd-006',
    n: 'Uji Ceremonial Matcha Tin Grade A 50g',
    p: 320000,
    o: 'global',
    c: 'Jepang',
    img: 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=640&q=80',
    cat: 'Kuliner',
    etd: '7–14 hari'
  },
  {
    id: 'prd-007',
    n: 'Kemeja Tenun Ikat Modern Slim Fit',
    p: 295000,
    o: 'lokal',
    c: 'Indonesia',
    img: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=640&q=80',
    cat: 'Fashion',
    etd: '2–4 hari'
  },
  {
    id: 'prd-008',
    n: 'Earbuds Studio ANC Bluetooth 5.3',
    p: 899000,
    o: 'global',
    c: 'Jerman',
    img: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=640&q=80',
    cat: 'Elektronik',
    etd: '8–14 hari'
  },
  {
    id: 'prd-009',
    n: 'Set Cangkir Keramik Handmade Kasongan',
    p: 155000,
    o: 'lokal',
    c: 'Indonesia',
    img: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=640&q=80',
    cat: 'Rumah Tangga',
    etd: '2–4 hari'
  },
  {
    id: 'prd-010',
    n: 'Stainless Vacuum Tumbler Insulated 600ml',
    p: 275000,
    o: 'global',
    c: 'Amerika Serikat',
    img: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=640&q=80',
    cat: 'Rumah Tangga',
    etd: '9–15 hari'
  },
  {
    id: 'prd-011',
    n: 'Balm Aromaterapi Sereh & Lavender Bali',
    p: 78000,
    o: 'lokal',
    c: 'Indonesia',
    img: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=640&q=80',
    cat: 'Kecantikan',
    etd: '2–3 hari'
  },
  {
    id: 'prd-012',
    n: 'Smart Desk Monitor Light Bar USB-C',
    p: 485000,
    o: 'global',
    c: 'Singapura',
    img: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=640&q=80',
    cat: 'Elektronik',
    etd: '5–8 hari'
  },
  {
    id: 'prd-013',
    n: 'Sneakers Kanvas Vulkanisir Bandung',
    p: 399000,
    o: 'lokal',
    c: 'Indonesia',
    img: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=640&q=80',
    cat: 'Fashion',
    etd: '1–3 hari'
  },
  {
    id: 'prd-014',
    n: 'Retro Handheld Game Console 64GB',
    p: 760000,
    o: 'global',
    c: 'Jepang',
    img: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=640&q=80',
    cat: 'Hobi & Gaming',
    etd: '7–12 hari'
  }
];

export const SAMPLE_PRODUCTS_DETAIL = {
  'prd-001': {
    desc: 'Biji kopi Arabika pilihan dari dataran tinggi Gayo, Aceh Tengah (1.500 mdpl). Profil roasting medium menghasilkan aroma floral, rasa cokelat hitam, dan tingkat keasaman seimbang.',
    stock: 48,
    spec: 'Asal: Aceh Tengah • Roast: Medium • Kemasan: Valve Pouch 250g',
    updatedAt: 1733600000000
  },
  'prd-002': {
    desc: 'Keyboard mekanikal compact 75% dengan dukungan QMK/VIA, hot-swappable PCB, dan koneksi Bluetooth 5.1 hingga 3 perangkat sekaligus.',
    stock: 14,
    spec: 'Switch: Brown Tactile • Layout: 84 Tombol • Baterai: 4000mAh',
    updatedAt: 1733600000000
  },
  'prd-003': {
    desc: 'Dijahit tangan oleh pengrajin Sukaregang, Garut menggunakan kulit sapi pull-up pilihan yang semakin berkilau seiring pemakaian.',
    stock: 19,
    spec: 'Material: Kulit Sapi Asli • Dimensi: 24 x 17 x 7 cm • Tali Adjustable',
    updatedAt: 1733600000000
  },
  'prd-004': {
    desc: 'Serum ringan dengan ekstrak Centella Asiatica murni dari Madagaskar yang diformulasikan di Korea untuk menenangkan kulit kemerahan dan memperkuat skin barrier.',
    stock: 32,
    spec: 'Isi: 55ml • Tekstur: Watery • Bebas Alkohol & Pewangi',
    updatedAt: 1733600000000
  },
  'prd-005': {
    desc: 'Kap lampu meja berbahan rotan alami ramah lingkungan yang dianyam pengrajin Cirebon. Menghadirkan pencahayaan hangat dan estetik untuk ruang tidur atau ruang kerja.',
    stock: 22,
    spec: 'Material: Rotan Alami • Fitting: E27 (termasuk kabel saklar 1.5m)',
    updatedAt: 1733600000000
  },
  'prd-006': {
    desc: 'Bubuk matcha panen pertama (First Harvest) dari perkebunan Uji, Kyoto. Warna hijau pekat alami dengan rasa umami lembut tanpa rasa pahit berlebih.',
    stock: 16,
    spec: 'Grade: Ceremonial • Berat Bersih: 50g • Kemasan Kaleng Kedap Udara',
    updatedAt: 1733600000000
  },
  'prd-007': {
    desc: 'Kemeja lengan pendek dengan motif tenun ikat kontemporer berbahan katun primisima yang adem, ringan, dan rapi untuk acara formal maupun kasual.',
    stock: 30,
    spec: 'Bahan: Katun Primisima • Ukuran: M, L, XL • Jahitan Rapi Berlapis',
    updatedAt: 1733600000000
  },
  'prd-008': {
    desc: 'Earbuds nirkabel dengan peredam bising aktif (Hybrid ANC hingga 42dB), driver dinamis 11mm, dan ketahanan baterai total hingga 34 jam bersama charging case.',
    stock: 11,
    spec: 'Bluetooth 5.3 • IPX5 Tahan Percikan • Fast Charging USB-C',
    updatedAt: 1733600000000
  },
  'prd-009': {
    desc: 'Satu set berisi 2 cangkir dan 2 tatakan keramik stoneware buatan tangan studio Kasongan, Yogyakarta. Aman untuk minuman panas maupun mesin pencuci piring.',
    stock: 27,
    spec: 'Kapasitas: 220ml/cangkir • Finishing: Matte Glaze • Isi: 4 pcs',
    updatedAt: 1733600000000
  },
  'prd-010': {
    desc: 'Botol minum dinding ganda berbahan stainless steel 18/8 food grade yang menjaga suhu dingin hingga 24 jam dan panas hingga 12 jam tanpa embun di luar.',
    stock: 40,
    spec: 'Kapasitas: 600ml • BPA-Free • Tutup Anti Bocor',
    updatedAt: 1733600000000
  },
  'prd-011': {
    desc: 'Balm relaksasi berbahan minyak esensial sereh wangi, lavender, dan beeswax alami dari Bali. Membantu meredakan pegal ringan serta memberikan efek tenang.',
    stock: 60,
    spec: 'Netto: 30g • Kemasan: Jar Kaca Amber • 100% Bahan Alami',
    updatedAt: 1733600000000
  },
  'prd-012': {
    desc: 'Lampu gantung monitor dengan desain optik asimetris yang menerangi area meja kerja tanpa memantul ke layar monitor. Dilengkapi dimmer sentuh 3 suhu warna.',
    stock: 20,
    spec: 'CRI > 95 • Suhu Warna: 3000K–6000K • Daya: USB-C 5V',
    updatedAt: 1733600000000
  },
  'prd-013': {
    desc: 'Sepatu sneakers lokal Bandung dengan upper kanvas 12oz yang kuat, sol karet vulkanisir fleksibel, dan insole empuk untuk pemakaian seharian.',
    stock: 25,
    spec: 'Upper: Kanvas 12oz • Outsole: Rubber Vulcanized • Size: 39–44',
    updatedAt: 1733600000000
  },
  'prd-014': {
    desc: 'Konsol game genggam retro berlayar IPS 3.5 inci tajam dengan baterai 3500mAh dan kartu memori 64GB untuk menemani perjalanan.',
    stock: 9,
    spec: 'Layar: 3.5" IPS 640x480 • Storage: 64GB MicroSD • Port: USB-C OTG',
    updatedAt: 1733600000000
  }
};

function readJSON(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan quota storage error
  }
}

/* ==========================================================================
   Keranjang Belanja (100% Client-Side localStorage — 0 Kuota Firebase)
   ========================================================================== */
export function getCart() {
  const data = readJSON(localStorage, CART_KEY, []);
  if (!Array.isArray(data)) return [];
  return data.map((item) => ({
    ...item,
    selected: item.selected !== false
  }));
}

export function saveCart(items) {
  writeJSON(localStorage, CART_KEY, items);
}

export function addToCart(product, qty = 1) {
  const cart = getCart();
  const safeQty = Math.max(1, Math.min(99, Number(qty) || 1));
  const existing = cart.find((item) => item.id === product.id);
  if (existing) {
    existing.qty = Math.min(99, existing.qty + safeQty);
    existing.selected = true;
  } else {
    cart.push({
      id: product.id,
      n: product.n,
      p: Number(product.p) || 0,
      o: product.o === 'global' ? 'global' : 'lokal',
      c: product.c || (product.o === 'global' ? 'Luar Negeri' : 'Indonesia'),
      img: product.img,
      etd: product.etd || (product.o === 'global' ? '7–14 hari' : '2–4 hari'),
      qty: safeQty,
      selected: true
    });
  }
  saveCart(cart);
  return cart;
}

export function updateCartItemQty(productId, delta) {
  const cart = getCart()
    .map((item) => (item.id === productId ? { ...item, qty: item.qty + delta } : item))
    .filter((item) => item.qty > 0);
  saveCart(cart);
  return cart;
}

export function toggleCartItemSelected(productId) {
  const cart = getCart().map((item) =>
    item.id === productId ? { ...item, selected: item.selected === false } : item
  );
  saveCart(cart);
  return cart;
}

export function setAllCartSelected(selected) {
  const cart = getCart().map((item) => ({ ...item, selected: Boolean(selected) }));
  saveCart(cart);
  return cart;
}

export function getSelectedCartItems(cart = getCart()) {
  return cart.filter((item) => item.selected !== false);
}

export function removeSelectedCartItems() {
  const cart = getCart().filter((item) => item.selected === false);
  saveCart(cart);
  return cart;
}

export function removeFromCart(productId) {
  const cart = getCart().filter((item) => item.id !== productId);
  saveCart(cart);
  return cart;
}

export function clearCart() {
  saveCart([]);
  return [];
}

export function getCartSummary(cart = getCart()) {
  return cart.reduce(
    (acc, item) => {
      const qty = Number(item.qty) || 0;
      const lineTotal = (Number(item.p) || 0) * qty;
      acc.totalItems += qty;
      acc.totalPrice += lineTotal;
      if (item.o === 'global') acc.hasGlobal = true;
      else acc.hasLokal = true;
      if (item.selected !== false) {
        acc.selectedCount += 1;
        acc.selectedQty += qty;
        acc.selectedPrice += lineTotal;
        if (item.o === 'global') acc.selectedHasGlobal = true;
        else acc.selectedHasLokal = true;
      }
      return acc;
    },
    {
      totalItems: 0,
      totalPrice: 0,
      hasLokal: false,
      hasGlobal: false,
      selectedCount: 0,
      selectedQty: 0,
      selectedPrice: 0,
      selectedHasLokal: false,
      selectedHasGlobal: false
    }
  );
}

/* ==========================================================================
   Wishlist (100% localStorage — 0 Kuota Firebase)
   ========================================================================== */
export function getWishlistIds() {
  const ids = readJSON(localStorage, WISHLIST_KEY, []);
  return Array.isArray(ids) ? ids : [];
}

export function isInWishlist(productId) {
  return getWishlistIds().includes(productId);
}

export function toggleWishlistId(productId) {
  const current = getWishlistIds();
  const exists = current.includes(productId);
  const next = exists ? current.filter((id) => id !== productId) : [productId, ...current].slice(0, 100);
  writeJSON(localStorage, WISHLIST_KEY, next);
  return { added: !exists, ids: next };
}

/* ==========================================================================
   Preferensi Pembayaran & Notifikasi Lokal
   ========================================================================== */
export function getPreferredPayment() {
  try {
    return localStorage.getItem(PREF_PAY_KEY) || 'QRIS / E-Wallet';
  } catch {
    return 'QRIS / E-Wallet';
  }
}

export function setPreferredPayment(method) {
  try {
    localStorage.setItem(PREF_PAY_KEY, String(method || 'QRIS / E-Wallet'));
  } catch {
    // ignore
  }
}

export function getReadNotificationIds() {
  const ids = readJSON(localStorage, READ_NOTIF_KEY, []);
  return Array.isArray(ids) ? ids : [];
}

export function markNotificationsRead(ids) {
  const merged = [...new Set([...getReadNotificationIds(), ...ids])].slice(-80);
  writeJSON(localStorage, READ_NOTIF_KEY, merged);
  return merged;
}

/* ==========================================================================
   Cache Katalog Produk (TTL 15 Menit di localStorage)
   ========================================================================== */
export function getCachedCatalog() {
  const cache = readJSON(localStorage, PRODUCTS_CACHE_KEY, null);
  if (!cache || !Array.isArray(cache.items) || !cache.cachedAt) return null;
  const age = Date.now() - cache.cachedAt;
  if (age > CACHE_TTL_MS) return null;
  return cache;
}

export function setCachedCatalog({ items, lastKey, hasMore, mode = 'demo', version = null }) {
  writeJSON(localStorage, PRODUCTS_CACHE_KEY, {
    items,
    lastKey: lastKey || null,
    hasMore: Boolean(hasMore),
    mode,
    version,
    cachedAt: Date.now()
  });
}

export function clearCachedCatalog() {
  try {
    localStorage.removeItem(PRODUCTS_CACHE_KEY);
  } catch {
    // ignore
  }
}

export function getCatalogCacheAgeLabel() {
  const cache = readJSON(localStorage, PRODUCTS_CACHE_KEY, null);
  if (!cache?.cachedAt) return 'Belum di-cache';
  const diffMin = Math.floor((Date.now() - cache.cachedAt) / 60000);
  if (diffMin < 1) return 'Cache baru saja diperbarui';
  return `Cache (${diffMin} mnt lalu)`;
}

/* ==========================================================================
   Riwayat Order ID Pelanggan (localStorage)
   ========================================================================== */
export function getMyOrderIds() {
  const ids = readJSON(localStorage, MY_ORDERS_KEY, []);
  return Array.isArray(ids) ? ids : [];
}

export function saveMyOrderId(orderId) {
  const ids = getMyOrderIds().filter((id) => id !== orderId);
  ids.unshift(orderId);
  writeJSON(localStorage, MY_ORDERS_KEY, ids.slice(0, 8));
}

/* ==========================================================================
   Cache Profil Akun (0 Kuota Read RTDB saat reload)
   ========================================================================== */
export function getCachedUserProfile(uid) {
  if (!uid) return null;
  return readJSON(localStorage, `${USER_PROFILE_PREFIX}${uid}`, null);
}

export function setCachedUserProfile(uid, profile) {
  if (!uid) return;
  writeJSON(localStorage, `${USER_PROFILE_PREFIX}${uid}`, profile);
}

/* ==========================================================================
   Demo Storage Fallback (jika Firebase belum dikonfigurasi)
   ========================================================================== */
export function getDemoCatalogAll() {
  const stored = readJSON(localStorage, DEMO_PRODUCTS_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) return stored;
  writeJSON(localStorage, DEMO_PRODUCTS_KEY, SAMPLE_PRODUCTS_LIST);
  return [...SAMPLE_PRODUCTS_LIST];
}

export function saveDemoProduct(listItem, detailItem) {
  const list = getDemoCatalogAll().filter((p) => p.id !== listItem.id);
  list.push(listItem);
  writeJSON(localStorage, DEMO_PRODUCTS_KEY, list);

  const details = readJSON(localStorage, DEMO_DETAILS_KEY, { ...SAMPLE_PRODUCTS_DETAIL });
  details[listItem.id] = detailItem;
  writeJSON(localStorage, DEMO_DETAILS_KEY, details);
}

export function deleteDemoProduct(productId) {
  const list = getDemoCatalogAll().filter((p) => p.id !== productId);
  writeJSON(localStorage, DEMO_PRODUCTS_KEY, list);

  const details = readJSON(localStorage, DEMO_DETAILS_KEY, { ...SAMPLE_PRODUCTS_DETAIL });
  delete details[productId];
  writeJSON(localStorage, DEMO_DETAILS_KEY, details);
}

export function getDemoProductDetail(productId) {
  const details = readJSON(localStorage, DEMO_DETAILS_KEY, null) || SAMPLE_PRODUCTS_DETAIL;
  return (
    details[productId] ||
    SAMPLE_PRODUCTS_DETAIL[productId] || {
      desc: 'Produk terkurasi dengan standar kualitas Baypall.',
      stock: 15,
      spec: 'Kualitas Terjamin • Pengemasan Aman',
      updatedAt: Date.now()
    }
  );
}

export function getDemoOrders() {
  const orders = readJSON(localStorage, DEMO_ORDERS_KEY, null);
  if (Array.isArray(orders)) return orders;
  const seedOrder = [
    {
      id: 'ORD-DEMO-1001',
      name: 'Rina Wijaya',
      phone: '081298765432',
      addr: 'Jl. Kemang Raya No. 45, Jakarta Selatan 12730',
      pay: 'QRIS / E-Wallet',
      note: 'Tolong kirim sore hari',
      items: [
        { id: 'prd-001', n: 'Kopi Arabika Gayo Single Origin 250g', qty: 2, p: 89000, o: 'lokal' },
        { id: 'prd-004', n: 'Centella Soothing Ampoule Serum 55ml', qty: 1, p: 245000, o: 'global' }
      ],
      total: 423000,
      status: 'Diproses',
      ts: Date.now() - 3600000
    }
  ];
  writeJSON(localStorage, DEMO_ORDERS_KEY, seedOrder);
  return seedOrder;
}

export function saveDemoOrder(order) {
  const orders = getDemoOrders().filter((o) => o.id !== order.id);
  orders.unshift(order);
  writeJSON(localStorage, DEMO_ORDERS_KEY, orders.slice(0, 30));
}

export function updateDemoOrderStatus(orderId, status) {
  const orders = getDemoOrders().map((o) => (o.id === orderId ? { ...o, status } : o));
  writeJSON(localStorage, DEMO_ORDERS_KEY, orders);
  return orders;
}

/* ==========================================================================
   Filter & Pencarian Client-Side (0 Kuota Database)
   ========================================================================== */
export function filterAndSortProducts(products, { queryText = '', origin = 'all', category = 'Semua', sort = 'default' }) {
  const q = queryText.trim().toLowerCase();

  let result = products.filter((item) => {
    if (origin !== 'all' && item.o !== origin) return false;
    if (category && category !== 'Semua' && item.cat !== category) return false;
    if (q) {
      const hay = `${item.n} ${item.cat} ${item.c}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === 'price-asc') {
    result = [...result].sort((a, b) => a.p - b.p);
  } else if (sort === 'price-desc') {
    result = [...result].sort((a, b) => b.p - a.p);
  } else if (sort === 'name-asc') {
    result = [...result].sort((a, b) => a.n.localeCompare(b.n, 'id'));
  }

  return result;
}
