import { firebaseConfig } from '../firebase-config.js';
import {
  checkUserAdminAccess,
  clearDetailCache,
  fetchCatalogPage,
  fetchMyAccountOrders,
  fetchProductDetail,
  fetchUserProfile,
  getLastKnownCatalogVersion,
  isLiveMode,
  isValidOrderId,
  observeAuthState,
  removeProductAtomic,
  resendVerificationEmail,
  saveProductAtomic,
  saveUserProfile,
  seedSampleCatalogToFirebase,
  sendResetPassword,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
  submitOrder,
  subscribeAdminOrders,
  subscribeCatalogVersion,
  subscribeSingleOrder,
  translateAuthError,
  updateOrderStatus
} from './firebase-service.js';
import {
  addToCart,
  clearCachedCatalog,
  filterAndSortProducts,
  getCart,
  getCartSummary,
  getCatalogCacheAgeLabel,
  getMyOrderIds,
  getPreferredPayment,
  getReadNotificationIds,
  getSelectedCartItems,
  getWishlistIds,
  isInWishlist,
  markNotificationsRead,
  removeFromCart,
  removeSelectedCartItems,
  saveMyOrderId,
  setAllCartSelected,
  setPreferredPayment,
  toggleCartItemSelected,
  toggleWishlistId,
  updateCartItemQty
} from './store.js';
import {
  announceSR,
  formatDateTime,
  formatRupiah,
  initDialogSystem,
  initFormValidationSync,
  renderAccountOrdersList,
  renderAccountView,
  renderAdminDashboard,
  renderAdminOrders,
  renderAdminProducts,
  renderAdminSystemStats,
  renderCartModal,
  renderCategoriesView,
  renderCategoryPills,
  renderCheckoutSummary,
  renderFlashSaleGrid,
  renderHeaderAccountState,
  renderHomeQuickCategories,
  renderNotificationsModal,
  renderOrderSuccessModal,
  renderProductDetailContent,
  renderProductDetailLoading,
  renderProductGrid,
  renderRecentOrderPills,
  renderTrackedOrder,
  renderWishlistGrid,
  safeImageUrl,
  setAdminNavVisibility,
  showToast,
  validateFormAndFocusFirst
} from './ui.js';

const state = {
  activeTab: 'catalog',
  activeAccountTab: 'orders',
  adminSubPage: 'dashboard',
  products: [],
  lastKey: null,
  hasMore: false,
  origin: 'all',
  category: 'Semua',
  catViewCategory: 'Semua',
  catViewQuery: '',
  queryText: '',
  sort: 'default',
  adminProductQuery: '',
  adminProductOrigin: 'all',
  adminProductSort: 'default',
  adminOrderStatusFilter: 'all',
  adminOrderQuery: '',
  adminOrdersCache: [],
  pendingDeleteProduct: null,
  lastCreatedOrder: null,
  activeOrderId: null,
  currentUser: null,
  userProfile: null,
  isAdmin: false,
  authMode: 'login',
  heroSlide: 0
};

// Handle unsubscribe listener real-time (onValue) & race-condition tokens
let adminOrdersUnsub = null;
let singleOrderUnsub = null;
let catalogVersionUnsub = null;
let adminOrdersSubToken = 0;
let singleOrderSubToken = 0;
let catalogVersionSubToken = 0;
let authChangeToken = 0;
let catalogRefreshInFlight = false;
let heroTimer = null;
let flashTimer = null;

function stopRealtimeListeners({ includeCatalog = false } = {}) {
  adminOrdersSubToken += 1;
  singleOrderSubToken += 1;

  if (typeof adminOrdersUnsub === 'function') {
    adminOrdersUnsub();
    adminOrdersUnsub = null;
  }
  if (typeof singleOrderUnsub === 'function') {
    singleOrderUnsub();
    singleOrderUnsub = null;
  }
  if (includeCatalog) {
    catalogVersionSubToken += 1;
    if (typeof catalogVersionUnsub === 'function') {
      catalogVersionUnsub();
      catalogVersionUnsub = null;
    }
  }
  updateListenerBadge('admin-listener-badge', false);
  updateListenerBadge('order-listener-badge', false);
}

async function startCatalogVersionListener() {
  if (!isLiveMode() || catalogVersionUnsub) return;
  const token = ++catalogVersionSubToken;
  try {
    const unsub = await subscribeCatalogVersion(
      (serverVer) => {
        if (token !== catalogVersionSubToken) return;
        const currentVer = getLastKnownCatalogVersion() || 0;
        if (serverVer > currentVer && !catalogRefreshInFlight) {
          loadCatalog({ forceRefresh: true });
        }
      },
      () => {}
    );
    if (token !== catalogVersionSubToken) {
      if (typeof unsub === 'function') unsub();
      return;
    }
    catalogVersionUnsub = unsub;
  } catch {
    // Abaikan jika offline saat menghubungkan listener versi ringan
  }
}

function updateListenerBadge(elementId, active) {
  const badge = document.getElementById(elementId);
  if (!badge) return;
  const dot = badge.querySelector('span');
  if (active) {
    badge.className = badge.className.includes('w-full')
      ? 'inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-2 text-[11px] font-extrabold text-emerald-900'
      : 'inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 shadow-sm';
    if (dot) dot.className = 'h-2 w-2 rounded-full bg-emerald-500 animate-pulse';
    badge.lastChild.textContent = 'Listener onValue aktif';
  } else {
    badge.className = badge.className.includes('w-full')
      ? 'inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-bold text-slate-600'
      : 'inline-flex items-center gap-1.5 self-start rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600';
    if (dot) dot.className = 'h-2 w-2 rounded-full bg-slate-400';
    badge.lastChild.textContent = 'Listener nonaktif';
  }
}

/* ==========================================================================
   Splash Screen, Hero Carousel & Flash Sale Countdown
   ========================================================================== */
function runSplashScreen() {
  const root = document.documentElement;
  const splash = document.getElementById('splash-screen');
  if (!root.classList.contains('baypall-splash-pending') || !splash) return;

  try {
    sessionStorage.setItem('baypall_splash_seen', '1');
  } catch {
    // ignore
  }

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const visibleDuration = prefersReduced ? 350 : 1200;
  const fadeDuration = prefersReduced ? 200 : 540;

  setTimeout(() => {
    splash.classList.add('is-leaving');
    setTimeout(() => {
      root.classList.remove('baypall-splash-pending');
    }, fadeDuration);
  }, visibleDuration);
}

function setHeroSlide(index) {
  const slides = document.querySelectorAll('[data-hero-slide]');
  const dots = document.querySelectorAll('[data-hero-dot]');
  if (!slides.length) return;
  const total = slides.length;
  state.heroSlide = ((index % total) + total) % total;

  slides.forEach((s, i) => s.classList.toggle('is-active', i === state.heroSlide));
  dots.forEach((d, i) => d.classList.toggle('is-active', i === state.heroSlide));
}

function initHeroCarousel() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  clearInterval(heroTimer);
  heroTimer = setInterval(() => {
    if (state.activeTab === 'catalog' && document.visibilityState === 'visible') {
      setHeroSlide(state.heroSlide + 1);
    }
  }, 5200);
}

function initFlashSaleTimer() {
  const hhEl = document.getElementById('flash-hh');
  const mmEl = document.getElementById('flash-mm');
  const ssEl = document.getElementById('flash-ss');
  if (!hhEl || !mmEl || !ssEl) return;

  const updateClock = () => {
    const now = new Date();
    const end = new Date(now);
    // Hitung mundur menuju blok 6 jam berikutnya agar selalu terlihat segar
    const nextBlockHour = (Math.floor(now.getHours() / 6) + 1) * 6;
    end.setHours(nextBlockHour, 0, 0, 0);
    const diffSec = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    hhEl.textContent = String(h).padStart(2, '0');
    mmEl.textContent = String(m).padStart(2, '0');
    ssEl.textContent = String(s).padStart(2, '0');
  };

  updateClock();
  clearInterval(flashTimer);
  flashTimer = setInterval(updateClock, 1000);
}

/* ==========================================================================
   Notifikasi Lokal (Promo + Pesanan Terakhir)
   ========================================================================== */
function buildNotificationsList() {
  const list = [
    {
      id: 'promo-bigsale-2026',
      title: '🔥 BIG SALE Diskon Hingga 70%',
      body: 'Cek penawaran Flash Sale hari ini untuk produk elektronik, fashion, dan kuliner pilihan.',
      time: 'Hari ini'
    }
  ];

  const recentIds = getMyOrderIds();
  if (recentIds[0]) {
    list.unshift({
      id: `order-${recentIds[0]}`,
      title: '📦 Pesanan Aktif Terdeteksi',
      body: `Pantau status real-time pesanan ${recentIds[0]} kapan saja di tab Pesanan.`,
      time: 'Terbaru'
    });
  }

  return list;
}

function refreshNotificationsBadge() {
  const notifs = buildNotificationsList();
  renderNotificationsModal(notifs, getReadNotificationIds());
}

/* ==========================================================================
   Navigasi Tab Utama & Sub-Halaman Akun
   ========================================================================== */
async function switchTab(tabName) {
  if (!['catalog', 'categories', 'orders', 'account', 'admin'].includes(tabName)) return;
  if (tabName === 'admin' && !state.isAdmin) return;
  state.activeTab = tabName;

  stopRealtimeListeners();

  document.getElementById('view-catalog').hidden = tabName !== 'catalog';
  document.getElementById('view-categories').hidden = tabName !== 'categories';
  document.getElementById('view-orders').hidden = tabName !== 'orders';
  document.getElementById('view-account').hidden = tabName !== 'account';
  document.getElementById('view-admin').hidden = tabName !== 'admin';

  for (const btn of document.querySelectorAll('.nav-tab-btn')) {
    const active = btn.dataset.navTab === tabName;
    if (btn.id === 'nav-admin-desktop') {
      btn.className = active
        ? 'nav-tab-btn inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 py-2 text-sm font-extrabold text-[#e11d2e] transition'
        : 'nav-tab-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-700 hover:bg-rose-50 hover:text-[#e11d2e] transition';
    } else {
      btn.className = active
        ? 'nav-tab-btn rounded-xl bg-rose-50 px-3.5 py-2 text-sm font-bold text-[#e11d2e] transition'
        : 'nav-tab-btn rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition';
    }
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }

  for (const btn of document.querySelectorAll('.mobile-nav-btn')) {
    const active = btn.dataset.navTab === tabName;
    btn.className = active
      ? 'mobile-nav-btn flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold text-[#e11d2e]'
      : 'mobile-nav-btn flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold text-slate-500';
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (tabName === 'categories') {
    refreshCategoriesView();
  } else if (tabName === 'admin') {
    await switchAdminSubPage(state.adminSubPage || 'dashboard');
  } else if (tabName === 'orders') {
    const recent = getMyOrderIds();
    const targetId = state.activeOrderId || recent[0] || null;
    renderRecentOrderPills(recent, targetId, startTrackingOrder);
    if (targetId) {
      document.getElementById('track-order-id').value = targetId;
      await startTrackingOrder(targetId);
    } else {
      renderTrackedOrder(null, null);
    }
  } else if (tabName === 'account') {
    renderAccountView(state.currentUser, state.userProfile, state.isAdmin);
    refreshWishlistUI();
    syncPreferredPaymentRadios();
    if (state.currentUser) {
      await loadMyAccountOrders();
    }
  }
}

function switchAccountTab(subTab) {
  if (!['orders', 'address', 'wishlist', 'payment'].includes(subTab)) return;
  state.activeAccountTab = subTab;

  for (const panelId of ['orders', 'address', 'wishlist', 'payment']) {
    const panel = document.getElementById(`account-panel-${panelId}`);
    if (panel) panel.hidden = panelId !== subTab;
  }

  for (const btn of document.querySelectorAll('.account-menu-btn')) {
    const active = btn.dataset.accountTab === subTab;
    btn.className = active
      ? 'account-menu-btn flex items-center justify-between rounded-2xl border border-[#e11d2e] bg-rose-50 p-3.5 text-left text-xs font-extrabold text-[#e11d2e] shadow-sm transition'
      : 'account-menu-btn flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 text-left text-xs font-bold text-slate-800 shadow-sm transition hover:border-rose-200';
  }

  if (subTab === 'wishlist') refreshWishlistUI();
  if (subTab === 'payment') syncPreferredPaymentRadios();
}

function syncPreferredPaymentRadios() {
  const pref = getPreferredPayment();
  for (const radio of document.querySelectorAll('input[name="prefPay"]')) {
    radio.checked = radio.value === pref;
  }
  for (const radio of document.querySelectorAll('#checkout-form input[name="pay"]')) {
    radio.checked = radio.value === pref;
  }
}

async function startTrackingOrder(orderId) {
  const cleanId = (orderId || '').trim();
  if (!cleanId) return;

  if (!isValidOrderId(cleanId)) {
    updateListenerBadge('order-listener-badge', false);
    showToast('Format ID pesanan tidak valid (tidak boleh mengandung . # $ [ ] /).', 'error');
    return;
  }

  state.activeOrderId = cleanId;
  const token = ++singleOrderSubToken;

  if (typeof singleOrderUnsub === 'function') {
    singleOrderUnsub();
    singleOrderUnsub = null;
  }

  renderRecentOrderPills(getMyOrderIds(), cleanId, startTrackingOrder);
  updateListenerBadge('order-listener-badge', true);

  try {
    const unsub = await subscribeSingleOrder(
      cleanId,
      (order) => {
        if (token !== singleOrderSubToken || state.activeTab !== 'orders') return;
        renderTrackedOrder(order, cleanId);
      },
      (err) => {
        if (token !== singleOrderSubToken) return;
        updateListenerBadge('order-listener-badge', false);
        showToast(`Gagal melacak pesanan: ${err.message}`, 'error');
      }
    );

    if (token !== singleOrderSubToken || state.activeTab !== 'orders') {
      if (typeof unsub === 'function') unsub();
      return;
    }
    singleOrderUnsub = unsub;
  } catch (err) {
    if (token === singleOrderSubToken) {
      updateListenerBadge('order-listener-badge', false);
      showToast(`Gagal melacak pesanan: ${err.message}`, 'error');
    }
  }
}

/* ==========================================================================
   Katalog, Kategori, Wishlist & Pagination
   ========================================================================== */
async function loadCatalog({ cursorKey = null, forceRefresh = false } = {}) {
  const isInitialOrRefresh = !cursorKey;
  if (isInitialOrRefresh) catalogRefreshInFlight = true;
  try {
    const res = await fetchCatalogPage({
      cursorKey,
      forceRefresh,
      existingItems: cursorKey ? state.products : null
    });
    state.products = res.items;
    state.lastKey = res.lastKey;
    state.hasMore = res.hasMore;

    updateCacheStatusUI(res.fromCache);
    applyCatalogFilters();
    refreshCategoriesView();
    refreshWishlistUI();

    if (state.isAdmin) {
      renderAdminProductsFiltered();
      renderAdminDashboard({
        products: state.products,
        orders: state.adminOrdersCache,
        onQuickEdit: requestAdminEditProduct
      });
      refreshAdminSystemStats();
    }
  } catch (err) {
    showToast(`Gagal memuat katalog: ${err.message}`, 'error');
  } finally {
    if (isInitialOrRefresh) catalogRefreshInFlight = false;
  }
}

function updateCacheStatusUI(fromCache) {
  const elStatus = document.getElementById('cache-status-text');
  if (!elStatus) return;
  elStatus.textContent = fromCache ? getCatalogCacheAgeLabel() : 'Baru disinkronkan';
}

function handleToggleWishlist(product) {
  const res = toggleWishlistId(product.id);
  showToast(res.added ? `"${product.n}" disimpan ke Wishlist.` : `"${product.n}" dihapus dari Wishlist.`, 'info');
  applyCatalogFilters();
  if (state.activeTab === 'categories') refreshCategoriesView();
  refreshWishlistUI();
  return res.added;
}

function refreshWishlistUI() {
  const ids = getWishlistIds();
  const matched = state.products.filter((p) => ids.includes(p.id));
  renderWishlistGrid(matched, {
    onSelectProduct: openProductDetail,
    onQuickAdd: (p) => handleAddToCart(p, 1),
    onToggleWishlist: handleToggleWishlist
  });
}

function refreshCategoriesView() {
  const categories = ['Semua', ...new Set(state.products.map((p) => p.cat).filter(Boolean))];
  if (!categories.includes(state.catViewCategory)) state.catViewCategory = 'Semua';

  renderCategoriesView({
    categories,
    products: state.products,
    activeCategory: state.catViewCategory,
    queryText: state.catViewQuery,
    wishlistIds: getWishlistIds(),
    onSelectCategory: (cat) => {
      state.catViewCategory = cat;
      refreshCategoriesView();
    },
    onSelectProduct: openProductDetail,
    onQuickAdd: (p) => handleAddToCart(p, 1),
    onToggleWishlist: handleToggleWishlist
  });
}

function applyCatalogFilters() {
  const wishIds = getWishlistIds();
  const categories = ['Semua', ...new Set(state.products.map((p) => p.cat).filter(Boolean))];
  if (!categories.includes(state.category)) state.category = 'Semua';

  renderHomeQuickCategories(state.products, (selectedCat, goToCategoriesView = false) => {
    state.catViewCategory = selectedCat;
    state.category = selectedCat;
    if (goToCategoriesView || !categories.includes(selectedCat)) {
      switchTab('categories');
    } else {
      applyCatalogFilters();
      document.getElementById('catalog-products-section')?.scrollIntoView({ behavior: 'smooth' });
    }
  });

  renderFlashSaleGrid(state.products, wishIds, {
    onSelectProduct: openProductDetail,
    onBuyNow: (p) => handleBuyNow(p, 1),
    onToggleWishlist: handleToggleWishlist
  });

  renderCategoryPills(categories, state.category, (selected) => {
    state.category = selected;
    applyCatalogFilters();
  });

  const filtered = filterAndSortProducts(state.products, {
    queryText: state.queryText,
    origin: state.origin,
    category: state.category,
    sort: state.sort
  });

  renderProductGrid(filtered, {
    wishlistIds: wishIds,
    onSelectProduct: openProductDetail,
    onQuickAdd: (product) => handleAddToCart(product, 1),
    onToggleWishlist: handleToggleWishlist
  });

  const countText = document.getElementById('catalog-count-text');
  if (countText) {
    countText.textContent = `Menampilkan ${filtered.length} dari ${state.products.length} produk dimuat`;
  }

  const hasFilter = state.origin !== 'all' || state.category !== 'Semua' || state.queryText.trim() !== '';
  const resetBtn = document.getElementById('reset-filter-btn');
  if (resetBtn) resetBtn.hidden = !hasFilter;

  const loadMoreBtn = document.getElementById('load-more-btn');
  const paginationHint = document.getElementById('pagination-hint');
  if (loadMoreBtn) loadMoreBtn.hidden = !state.hasMore;
  if (paginationHint) {
    paginationHint.textContent = state.hasMore
      ? 'Klik untuk mengambil maksimal 12 produk berikutnya dari Firebase.'
      : state.products.length
        ? 'Semua produk di katalog sudah ditampilkan.'
        : '';
  }
}

function syncSearchInputs(val) {
  state.queryText = val;
  const h = document.getElementById('header-search-input');
  const m = document.getElementById('mobile-search-input');
  if (h && h.value !== val) h.value = val;
  if (m && m.value !== val) m.value = val;
}

function resetFilters() {
  state.origin = 'all';
  state.category = 'Semua';
  state.sort = 'default';
  syncSearchInputs('');
  const sortEl = document.getElementById('sort-select');
  if (sortEl) sortEl.value = 'default';
  syncOriginButtonStyles();
  applyCatalogFilters();
}

function syncOriginButtonStyles() {
  for (const btn of document.querySelectorAll('.origin-pill')) {
    const origin = btn.dataset.origin;
    const active = origin === state.origin;
    btn.setAttribute('aria-pressed', String(active));

    if (active) {
      btn.className =
        origin === 'lokal'
          ? 'origin-pill inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white shadow-sm transition'
          : origin === 'global'
            ? 'origin-pill inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-1.5 text-xs font-extrabold text-white shadow-sm transition'
            : 'origin-pill min-h-[38px] rounded-full bg-[#e11d2e] px-4 py-1.5 text-xs font-extrabold text-white shadow-sm transition';
    } else {
      btn.className =
        'origin-pill inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition';
    }
  }
}

/* ==========================================================================
   Modal Detail Produk, Keranjang, Checkout & Order Success
   ========================================================================== */
async function openProductDetail(product) {
  const dlg = document.getElementById('dialog-product');
  if (!dlg) return;
  renderProductDetailLoading(product);
  dlg.showModal();

  try {
    const detail = await fetchProductDetail(product.id);
    renderProductDetailContent(product, detail, {
      isWishlisted: isInWishlist(product.id),
      onToggleWishlist: handleToggleWishlist,
      onAddToCart: (prod, qty) => {
        handleAddToCart(prod, qty);
        dlg.close('added');
      },
      onBuyNow: (prod, qty) => {
        dlg.close('buy-now');
        handleBuyNow(prod, qty);
      }
    });
  } catch (err) {
    showToast(`Gagal mengambil detail produk: ${err.message}`, 'error');
  }
}

function handleAddToCart(product, qty = 1) {
  const cart = addToCart(product, qty);
  syncCartBadges(cart);
  const msg = `${product.n} (${qty}×) ditambahkan ke keranjang.`;
  showToast(msg, 'success');
  announceSR(msg);
}

function handleBuyNow(product, qty = 1) {
  // Pilih hanya item ini lalu langsung buka Checkout
  setAllCartSelected(false);
  const cart = addToCart(product, qty);
  syncCartBadges(cart);
  openCheckoutModal();
}

function syncCartBadges(cart = getCart()) {
  const { totalItems } = getCartSummary(cart);
  const headerBadge = document.getElementById('cart-count-header');
  const mobileBadge = document.getElementById('cart-count-mobile');
  if (headerBadge) headerBadge.textContent = String(totalItems);
  if (mobileBadge) mobileBadge.textContent = String(totalItems);
}

function openCartModal() {
  const dlg = document.getElementById('dialog-cart');
  if (!dlg) return;
  refreshCartUI();
  dlg.showModal();
}

function refreshCartUI() {
  const cart = getCart();
  const summary = getCartSummary(cart);
  syncCartBadges(cart);
  renderCartModal(cart, summary, {
    onToggleSelect: (id) => {
      toggleCartItemSelected(id);
      refreshCartUI();
    },
    onToggleAll: (checked) => {
      setAllCartSelected(checked);
      refreshCartUI();
    },
    onRemoveSelected: () => {
      removeSelectedCartItems();
      refreshCartUI();
      showToast('Produk terpilih dihapus dari keranjang.', 'info');
    },
    onUpdateQty: (id, delta) => {
      updateCartItemQty(id, delta);
      refreshCartUI();
    },
    onRemove: (id) => {
      removeFromCart(id);
      refreshCartUI();
    },
    onOpenCheckout: () => {
      document.getElementById('dialog-cart').close('checkout');
      openCheckoutModal();
    }
  });
}

function openCheckoutModal() {
  const selected = getSelectedCartItems();
  if (!selected.length) {
    showToast('Pilih minimal 1 produk di keranjang untuk checkout.', 'info');
    return;
  }
  const summary = getCartSummary(getCart());
  renderCheckoutSummary(selected, summary);
  syncPreferredPaymentRadios();

  const nameInput = document.getElementById('chk-name');
  const phoneInput = document.getElementById('chk-phone');
  const addrInput = document.getElementById('chk-address');
  if (nameInput && !nameInput.value) {
    nameInput.value = state.userProfile?.name || state.currentUser?.displayName || '';
  }
  if (phoneInput && !phoneInput.value && state.userProfile?.phone) {
    phoneInput.value = state.userProfile.phone;
  }
  if (addrInput && !addrInput.value && state.userProfile?.addr) {
    addrInput.value = state.userProfile.addr;
  }

  const dlg = document.getElementById('dialog-checkout');
  dlg?.showModal();
  nameInput?.focus();
}

/* ==========================================================================
   Autentikasi & Akun
   ========================================================================== */
function setAuthModalMode(mode) {
  state.authMode = mode === 'register' ? 'register' : 'login';
  const isReg = state.authMode === 'register';

  const titleEl = document.getElementById('dialog-auth-title');
  const loginTab = document.getElementById('auth-mode-login');
  const regTab = document.getElementById('auth-mode-register');
  const nameWrap = document.getElementById('auth-name-wrap');
  const nameInput = document.getElementById('auth-name');
  const pwdInput = document.getElementById('auth-password');
  const forgotBtn = document.getElementById('auth-forgot-btn');
  const submitBtn = document.getElementById('auth-submit-btn');

  if (titleEl) titleEl.textContent = isReg ? 'Daftar Akun Baypallshop' : 'Masuk ke Baypallshop';
  if (loginTab) {
    loginTab.setAttribute('aria-pressed', String(!isReg));
    loginTab.className = !isReg
      ? 'min-h-[40px] rounded-lg bg-white text-xs font-extrabold text-[#e11d2e] shadow-sm'
      : 'min-h-[40px] rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900';
  }
  if (regTab) {
    regTab.setAttribute('aria-pressed', String(isReg));
    regTab.className = isReg
      ? 'min-h-[40px] rounded-lg bg-white text-xs font-extrabold text-[#e11d2e] shadow-sm'
      : 'min-h-[40px] rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900';
  }
  if (nameWrap) nameWrap.hidden = !isReg;
  if (nameInput) nameInput.required = isReg;
  if (pwdInput) pwdInput.setAttribute('autocomplete', isReg ? 'new-password' : 'current-password');
  if (forgotBtn) forgotBtn.hidden = isReg;
  if (submitBtn) submitBtn.textContent = isReg ? 'Buat Akun Sekarang' : 'Masuk Sekarang';
}

function openAuthModal(mode = 'login') {
  setAuthModalMode(mode);
  const dlg = document.getElementById('dialog-auth');
  if (!dlg) return;
  dlg.showModal();
  const focusId = state.authMode === 'register' ? 'auth-name' : 'auth-email';
  document.getElementById(focusId)?.focus();
}

async function handleGoogleLogin() {
  try {
    await signInWithGoogle();
    const dlg = document.getElementById('dialog-auth');
    if (dlg?.open) dlg.close('google');
    showToast('Berhasil masuk dengan Google!', 'success');
  } catch (err) {
    showToast(translateAuthError(err), 'error');
  }
}

async function loadMyAccountOrders() {
  if (!state.currentUser) return;
  try {
    const orders = await fetchMyAccountOrders(state.currentUser.uid);
    renderAccountOrdersList(orders, async (orderId) => {
      state.activeOrderId = orderId;
      await switchTab('orders');
    });
  } catch (err) {
    showToast(`Gagal memuat riwayat pesanan: ${err.message}`, 'error');
  }
}

/* ==========================================================================
   SELLER CENTER / ADMIN DASHBOARD (5 Sub-Halaman)
   ========================================================================== */
async function switchAdminSubPage(page) {
  if (!['dashboard', 'add', 'products', 'orders', 'settings'].includes(page) || !state.isAdmin) return;
  state.adminSubPage = page;

  const needsOrdersListener = page === 'dashboard' || page === 'orders';

  if (!needsOrdersListener) {
    adminOrdersSubToken += 1;
    if (typeof adminOrdersUnsub === 'function') {
      adminOrdersUnsub();
      adminOrdersUnsub = null;
    }
    updateListenerBadge('admin-listener-badge', false);
  }

  for (const p of ['dashboard', 'add', 'products', 'orders', 'settings']) {
    const panel = document.getElementById(`admin-page-${p}`);
    if (panel) panel.hidden = p !== page;
  }

  for (const btn of document.querySelectorAll('.admin-subnav-btn')) {
    const active = btn.dataset.adminPage === page;
    const isSettings = btn.dataset.adminPage === 'settings';
    const spanCls = isSettings ? 'col-span-2 sm:col-span-1 lg:col-span-1' : '';
    btn.setAttribute('aria-pressed', String(active));
    btn.className = active
      ? `admin-subnav-btn flex w-full min-w-0 items-center justify-between gap-1.5 rounded-xl bg-[#e11d2e] px-3 py-2.5 text-xs font-extrabold text-white shadow-sm transition lg:px-3.5 lg:text-sm ${spanCls}`.trim()
      : `admin-subnav-btn flex w-full min-w-0 items-center justify-between gap-1.5 rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition lg:px-3.5 lg:text-sm ${spanCls}`.trim();
    const badge = btn.querySelector('span:last-child');
    if (badge && (btn.dataset.adminPage === 'products' || btn.dataset.adminPage === 'orders')) {
      badge.className = active
        ? 'shrink-0 rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-extrabold text-white'
        : btn.dataset.adminPage === 'orders'
          ? 'shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900'
          : 'shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-extrabold text-slate-800';
    }
  }

  renderAdminProductsFiltered();
  if (page === 'dashboard') {
    renderAdminDashboard({
      products: state.products,
      orders: state.adminOrdersCache,
      onQuickEdit: requestAdminEditProduct
    });
  }
  if (page === 'add') updateAdminLivePreview();
  if (page === 'settings') refreshAdminSystemStats();

  if (needsOrdersListener && !adminOrdersUnsub) {
    const token = ++adminOrdersSubToken;
    updateListenerBadge('admin-listener-badge', true);
    try {
      const unsub = await subscribeAdminOrders(
        (orders) => {
          if (token !== adminOrdersSubToken || state.activeTab !== 'admin') return;
          state.adminOrdersCache = orders;
          renderAdminOrders(
            orders,
            { onStatusChange: handleAdminOrderStatus, onCopyDetail: handleCopyOrderDetail },
            { statusFilter: state.adminOrderStatusFilter, queryText: state.adminOrderQuery }
          );
          if (state.adminSubPage === 'dashboard') {
            renderAdminDashboard({
              products: state.products,
              orders,
              onQuickEdit: requestAdminEditProduct
            });
          }
        },
        (err) => {
          if (token !== adminOrdersSubToken) return;
          updateListenerBadge('admin-listener-badge', false);
          showToast(`Gagal memantau pesanan: ${err.message}`, 'error');
        }
      );

      if (token !== adminOrdersSubToken || state.activeTab !== 'admin') {
        if (typeof unsub === 'function') unsub();
        return;
      }
      adminOrdersUnsub = unsub;
    } catch (err) {
      if (token === adminOrdersSubToken) {
        updateListenerBadge('admin-listener-badge', false);
        showToast(`Gagal memantau pesanan: ${err.message}`, 'error');
      }
    }
  }
}

function updateAdminLivePreview() {
  const name = document.getElementById('adm-name')?.value.trim() || 'Nama Produk Anda';
  const price = Number(document.getElementById('adm-price')?.value) || 0;
  const stock = Number(document.getElementById('adm-stock')?.value) || 0;
  const origin = document.getElementById('adm-origin')?.value || 'lokal';
  const country = document.getElementById('adm-country')?.value.trim() || (origin === 'global' ? 'Impor' : 'Indonesia');
  const cat = document.getElementById('adm-category')?.value.trim() || 'Kategori';
  const etd = document.getElementById('adm-etd')?.value.trim() || (origin === 'global' ? '7–14 hari' : '2–4 hari');
  const imgUrl = document.getElementById('adm-img')?.value.trim() || '';

  const pImg = document.getElementById('adm-preview-img');
  const pOrigin = document.getElementById('adm-preview-origin');
  const pCat = document.getElementById('adm-preview-cat');
  const pName = document.getElementById('adm-preview-name');
  const pPrice = document.getElementById('adm-preview-price');
  const pEtd = document.getElementById('adm-preview-etd');

  if (pImg) pImg.src = imgUrl ? safeImageUrl(imgUrl) : './assets/logo.png';
  if (pOrigin) {
    pOrigin.textContent = origin === 'global' ? `Luar Negeri • ${country}` : `Lokal • ${country}`;
    pOrigin.className =
      origin === 'global'
        ? 'absolute left-2.5 top-2.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800'
        : 'absolute left-2.5 top-2.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800';
  }
  if (pCat) pCat.textContent = cat;
  if (pName) pName.textContent = name;
  if (pPrice) pPrice.textContent = formatRupiah(price);
  if (pEtd) pEtd.textContent = `Estimasi tiba: ${etd} • Stok: ${stock}`;
}

function renderAdminProductsFiltered() {
  const q = state.adminProductQuery.trim().toLowerCase();
  let matched = state.products.filter((p) => {
    if (state.adminProductOrigin !== 'all' && p.o !== state.adminProductOrigin) return false;
    if (q) {
      const hay = `${p.id} ${p.n} ${p.cat} ${p.c}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (state.adminProductSort === 'price-asc') matched = [...matched].sort((a, b) => a.p - b.p);
  else if (state.adminProductSort === 'price-desc') matched = [...matched].sort((a, b) => b.p - a.p);
  else if (state.adminProductSort === 'name-asc') matched = [...matched].sort((a, b) => a.n.localeCompare(b.n, 'id'));

  renderAdminProducts(
    matched,
    {
      onEdit: requestAdminEditProduct,
      onDuplicate: handleAdminDuplicateProduct,
      onDelete: requestAdminDeleteProduct
    },
    { totalCount: state.products.length }
  );

  const loadMoreAdminBtn = document.getElementById('admin-load-more-products-btn');
  if (loadMoreAdminBtn) loadMoreAdminBtn.hidden = !state.hasMore;
}

async function handleAdminDuplicateProduct(product) {
  if (!state.isAdmin || !product) return;
  await switchAdminSubPage('add');
  document.getElementById('adm-name').value = `${product.n} (Salinan)`;
  document.getElementById('adm-price').value = String(product.p || '');
  document.getElementById('adm-origin').value = product.o === 'global' ? 'global' : 'lokal';
  document.getElementById('adm-country').value = product.c || 'Indonesia';
  document.getElementById('adm-category').value = product.cat || '';
  document.getElementById('adm-etd').value = product.etd || '2–3 hari';
  document.getElementById('adm-img').value = product.img || '';
  try {
    const detail = await fetchProductDetail(product.id);
    document.getElementById('adm-stock').value = String(detail?.stock ?? 10);
    document.getElementById('adm-spec').value = detail?.spec || '';
    document.getElementById('adm-desc').value = detail?.desc || '';
  } catch {
    // ignore
  }
  updateAdminLivePreview();
  showToast('Produk diduplikat ke form. Silakan ubah lalu simpan.', 'info');
  document.getElementById('adm-name')?.focus();
}

async function requestAdminEditProduct(product) {
  if (!state.isAdmin || !product) return;
  const dlg = document.getElementById('dialog-edit-product');
  if (!dlg) return;

  document.getElementById('edit-prod-id').value = product.id;
  document.getElementById('edit-prod-name').value = product.n || '';
  document.getElementById('edit-prod-price').value = String(product.p || '');
  document.getElementById('edit-prod-origin').value = product.o === 'global' ? 'global' : 'lokal';
  document.getElementById('edit-prod-country').value = product.c || '';
  document.getElementById('edit-prod-category').value = product.cat || '';
  document.getElementById('edit-prod-etd').value = product.etd || '';
  document.getElementById('edit-prod-img').value = product.img || '';
  document.getElementById('edit-prod-preview-img').src = safeImageUrl(product.img || '');
  document.getElementById('edit-prod-stock').value = '0';
  document.getElementById('edit-prod-spec').value = '';
  document.getElementById('edit-prod-desc').value = 'Memuat detail...';

  dlg.showModal();
  document.getElementById('edit-prod-name')?.focus();

  try {
    const detail = await fetchProductDetail(product.id);
    document.getElementById('edit-prod-stock').value = String(detail?.stock ?? 0);
    document.getElementById('edit-prod-spec').value = detail?.spec || '';
    document.getElementById('edit-prod-desc').value = detail?.desc || '';
  } catch (err) {
    showToast(`Gagal mengambil detail produk: ${err.message}`, 'error');
  }
}

function requestAdminDeleteProduct(product) {
  if (!state.isAdmin || !product) return;
  state.pendingDeleteProduct = product;
  const desc = document.getElementById('confirm-delete-desc');
  if (desc) {
    desc.textContent = `Yakin ingin menghapus "${product.n}" (${product.id})? Produk akan langsung dihapus dari katalog dan Firebase.`;
  }
  document.getElementById('dialog-confirm-delete')?.showModal();
}

async function handleAdminOrderStatus(orderId, newStatus) {
  if (!state.isAdmin) return;
  try {
    await updateOrderStatus(orderId, newStatus);
    showToast(`Status ${orderId} diubah menjadi ${newStatus}.`, 'success');
    if (!isLiveMode() && state.activeTab === 'admin') {
      const unsub = await subscribeAdminOrders((orders) => {
        state.adminOrdersCache = orders;
        renderAdminOrders(
          orders,
          { onStatusChange: handleAdminOrderStatus, onCopyDetail: handleCopyOrderDetail },
          { statusFilter: state.adminOrderStatusFilter, queryText: state.adminOrderQuery }
        );
      });
      if (typeof unsub === 'function') unsub();
    }
  } catch (err) {
    if (state.activeTab === 'admin' && state.adminSubPage === 'orders') {
      renderAdminOrders(
        state.adminOrdersCache,
        { onStatusChange: handleAdminOrderStatus, onCopyDetail: handleCopyOrderDetail },
        { statusFilter: state.adminOrderStatusFilter, queryText: state.adminOrderQuery }
      );
    }
    showToast(`Gagal mengubah status: ${err.message}`, 'error');
  }
}

async function handleCopyOrderDetail(order) {
  const txt = [
    `Order: ${order.id}`,
    `Tanggal: ${formatDateTime(order.ts)}`,
    `Status: ${order.status}`,
    `Penerima: ${order.name} (${order.phone})`,
    `Alamat: ${order.addr}`,
    `Pembayaran: ${order.pay || '-'}`,
    `Total: ${formatRupiah(order.total)}`
  ].join('\n');
  try {
    await navigator.clipboard.writeText(txt);
    showToast('Detail pesanan disalin ke clipboard.', 'success');
  } catch {
    showToast('Gagal menyalin otomatis.', 'info');
  }
}

function exportOrdersToCSV() {
  const orders = state.adminOrdersCache;
  if (!orders.length) {
    showToast('Belum ada data pesanan untuk diekspor.', 'info');
    return;
  }
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const rows = [
    ['ID', 'Tanggal', 'Nama', 'HP', 'Alamat', 'Pembayaran', 'Status', 'Total'].map(esc).join(',')
  ];
  for (const o of orders) {
    rows.push(
      [o.id, formatDateTime(o.ts), o.name, o.phone, o.addr, o.pay || '-', o.status, o.total].map(esc).join(',')
    );
  }
  downloadFile(`baypallshop-orders-${new Date().toISOString().slice(0, 10)}.csv`, rows.join('\n'), 'text/csv;charset=utf-8;');
  showToast('CSV pesanan berhasil diunduh.', 'success');
}

function exportCatalogToJSON() {
  const json = JSON.stringify(state.products, null, 2);
  downloadFile(`baypallshop-catalog-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
  showToast('JSON katalog berhasil diunduh.', 'success');
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function handleAdminDeleteProduct(product) {
  if (!state.isAdmin || !product) return;
  try {
    await removeProductAtomic(product.id);
    state.products = state.products.filter((p) => p.id !== product.id);
    applyCatalogFilters();
    refreshCategoriesView();
    renderAdminProductsFiltered();
    showToast(`Produk "${product.n}" berhasil dihapus.`, 'info');
  } catch (err) {
    showToast(`Gagal menghapus produk: ${err.message}`, 'error');
  }
}

function refreshAdminSystemStats() {
  const ver = getLastKnownCatalogVersion();
  renderAdminSystemStats([
    { label: 'Mode Koneksi', value: isLiveMode() ? 'Firebase Live (Real-Time)' : 'Mode Demo Lokal', highlight: isLiveMode() ? 'text-emerald-700' : 'text-amber-700' },
    { label: 'Firebase Project ID', value: firebaseConfig.projectId || '-' },
    { label: 'Database URL', value: firebaseConfig.databaseURL || '-' },
    { label: 'Versi Katalog Server', value: ver ? `${ver} (${formatDateTime(ver)})` : 'Belum disinkronkan' },
    { label: 'Status Cache Lokal', value: getCatalogCacheAgeLabel() },
    { label: 'Produk Dimuat / Listener', value: `${state.products.length} produk • ${catalogVersionUnsub ? 'Catalog Sync ON' : 'OFF'}` }
  ]);
}

/* ==========================================================================
   Setup Banner, Service Worker & Event Wiring
   ========================================================================== */
function setupConnectionBanner() {
  const live = isLiveMode();
  const badge = document.getElementById('connection-badge');
  const badgeText = document.getElementById('connection-badge-text');
  const demoBanner = document.getElementById('demo-notice-banner');

  if (live) {
    if (badge) {
      badge.className =
        'hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 xl:inline-flex';
      const dot = badge.querySelector('span');
      if (dot) dot.className = 'h-2 w-2 rounded-full bg-emerald-500';
    }
    if (badgeText) badgeText.textContent = 'Firebase Live';
    if (demoBanner) demoBanner.hidden = true;
  } else {
    if (demoBanner) demoBanner.hidden = false;
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function bindEvents() {
  document.getElementById('brand-home-btn')?.addEventListener('click', () => switchTab('catalog'));

  for (const btn of document.querySelectorAll('[data-nav-tab]')) {
    btn.addEventListener('click', () => switchTab(btn.dataset.navTab));
  }

  for (const btn of document.querySelectorAll('[data-scroll-target]')) {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.scrollTarget)?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  for (const btn of document.querySelectorAll('[data-jump-origin]')) {
    btn.addEventListener('click', () => {
      state.origin = btn.dataset.jumpOrigin;
      syncOriginButtonStyles();
      applyCatalogFilters();
      document.getElementById('catalog-products-section')?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  // Hero carousel controls
  document.getElementById('hero-prev-btn')?.addEventListener('click', () => setHeroSlide(state.heroSlide - 1));
  document.getElementById('hero-next-btn')?.addEventListener('click', () => setHeroSlide(state.heroSlide + 1));
  for (const dot of document.querySelectorAll('[data-hero-dot]')) {
    dot.addEventListener('click', () => setHeroSlide(Number(dot.dataset.heroDot)));
  }

  // Header search inputs
  const handleGlobalSearch = (e) => {
    syncSearchInputs(e.target.value);
    if (state.activeTab !== 'catalog' && e.target.value.trim()) {
      switchTab('catalog');
    }
    applyCatalogFilters();
  };
  document.getElementById('header-search-input')?.addEventListener('input', handleGlobalSearch);
  document.getElementById('mobile-search-input')?.addEventListener('input', handleGlobalSearch);
  document.getElementById('cat-view-search')?.addEventListener('input', (e) => {
    state.catViewQuery = e.target.value;
    refreshCategoriesView();
  });

  // Cart & Notifications
  document.getElementById('open-cart-header-btn')?.addEventListener('click', openCartModal);
  document.getElementById('open-cart-mobile-btn')?.addEventListener('click', openCartModal);
  document.getElementById('open-notif-btn')?.addEventListener('click', () => {
    refreshNotificationsBadge();
    document.getElementById('dialog-notifications')?.showModal();
  });
  document.getElementById('mark-notif-read-btn')?.addEventListener('click', () => {
    const ids = buildNotificationsList().map((n) => n.id);
    markNotificationsRead(ids);
    refreshNotificationsBadge();
    showToast('Semua notifikasi ditandai dibaca.', 'info');
  });

  // Order Success Track Button
  document.getElementById('order-success-track-btn')?.addEventListener('click', async () => {
    document.getElementById('dialog-order-success')?.close('track');
    if (state.lastCreatedOrder?.id) {
      state.activeOrderId = state.lastCreatedOrder.id;
      await switchTab('orders');
    }
  });

  // Header & Account Auth Controls
  document.getElementById('header-account-btn')?.addEventListener('click', () => {
    if (state.currentUser) switchTab('account');
    else openAuthModal('login');
  });
  document.getElementById('account-open-login-btn')?.addEventListener('click', () => openAuthModal('login'));
  document.getElementById('account-open-register-btn')?.addEventListener('click', () => openAuthModal('register'));
  document.getElementById('account-google-quick-btn')?.addEventListener('click', handleGoogleLogin);
  document.getElementById('auth-google-btn')?.addEventListener('click', handleGoogleLogin);
  document.getElementById('auth-mode-login')?.addEventListener('click', () => setAuthModalMode('login'));
  document.getElementById('auth-mode-register')?.addEventListener('click', () => setAuthModalMode('register'));

  // Account sub-tabs
  for (const btn of document.querySelectorAll('.account-menu-btn')) {
    btn.addEventListener('click', () => switchAccountTab(btn.dataset.accountTab));
  }
  for (const radio of document.querySelectorAll('input[name="prefPay"]')) {
    radio.addEventListener('change', (e) => {
      setPreferredPayment(e.target.value);
      syncPreferredPaymentRadios();
      showToast(`Metode pembayaran default diatur ke ${e.target.value}.`, 'success');
    });
  }

  // Show/Hide Password
  const togglePwdBtn = document.getElementById('auth-toggle-pwd-btn');
  const authPwdInput = document.getElementById('auth-password');
  togglePwdBtn?.addEventListener('click', () => {
    if (!authPwdInput) return;
    const isVisible = authPwdInput.type === 'text';
    authPwdInput.type = isVisible ? 'password' : 'text';
    togglePwdBtn.setAttribute('aria-pressed', String(!isVisible));
    togglePwdBtn.textContent = isVisible ? 'Tampilkan' : 'Sembunyikan';
  });

  // Reset Password
  document.getElementById('auth-forgot-btn')?.addEventListener('click', async () => {
    const emailInput = document.getElementById('auth-email');
    if (!emailInput?.value.trim() || !emailInput.checkValidity()) {
      emailInput?.focus();
      showToast('Masukkan alamat email terlebih dahulu.', 'info');
      return;
    }
    try {
      await sendResetPassword(emailInput.value.trim());
      showToast('Tautan reset kata sandi telah dikirim ke email Anda.', 'success');
    } catch (err) {
      showToast(translateAuthError(err), 'error');
    }
  });

  // Login/Register Submit
  const authForm = document.getElementById('auth-form');
  authForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateFormAndFocusFirst(authForm)) return;

    const btn = document.getElementById('auth-submit-btn');
    btn.disabled = true;
    btn.textContent = state.authMode === 'register' ? 'Mendaftarkan...' : 'Memproses...';

    try {
      const fd = new FormData(authForm);
      const email = String(fd.get('email') || '');
      const password = String(fd.get('password') || '');
      const name = String(fd.get('name') || '');

      if (state.authMode === 'register') {
        await signUpWithEmail({ name, email, password });
        showToast('Akun berhasil dibuat! Email verifikasi dikirim.', 'success');
      } else {
        await signInWithEmail({ email, password });
        showToast('Selamat datang kembali di Baypallshop!', 'success');
      }

      authForm.reset();
      document.getElementById('dialog-auth')?.close('auth-ok');
    } catch (err) {
      showToast(translateAuthError(err), 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = state.authMode === 'register' ? 'Buat Akun Sekarang' : 'Masuk Sekarang';
    }
  });

  // Account Actions
  document.getElementById('account-copy-uid-btn')?.addEventListener('click', async () => {
    const uid = state.currentUser?.uid;
    if (!uid) return;
    try {
      await navigator.clipboard.writeText(uid);
      showToast('ID Akun (UID) disalin.', 'success');
    } catch {
      showToast(`UID: ${uid}`, 'info');
    }
  });
  document.getElementById('account-logout-btn')?.addEventListener('click', async () => {
    await signOutUser();
    showToast('Anda telah keluar dari akun.', 'info');
  });
  document.getElementById('account-resend-verify-btn')?.addEventListener('click', async () => {
    try {
      await resendVerificationEmail();
      showToast('Email verifikasi dikirim ulang.', 'success');
    } catch (err) {
      showToast(translateAuthError(err), 'error');
    }
  });

  const profileForm = document.getElementById('account-profile-form');
  profileForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.currentUser || !validateFormAndFocusFirst(profileForm)) return;

    const btn = document.getElementById('prof-save-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
    try {
      const fd = new FormData(profileForm);
      state.userProfile = await saveUserProfile(state.currentUser.uid, {
        name: String(fd.get('name') || ''),
        phone: String(fd.get('phone') || ''),
        addr: String(fd.get('addr') || '')
      });
      showToast('Profil pengiriman berhasil disimpan!', 'success');
    } catch (err) {
      showToast(`Gagal menyimpan profil: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Profil Pengiriman';
    }
  });

  document.getElementById('refresh-account-orders-btn')?.addEventListener('click', loadMyAccountOrders);

  // Catalog Filters
  document.getElementById('filter-form')?.addEventListener('submit', (e) => e.preventDefault());
  document.getElementById('sort-select')?.addEventListener('change', (e) => {
    state.sort = e.target.value;
    applyCatalogFilters();
  });
  for (const btn of document.querySelectorAll('.origin-pill')) {
    btn.addEventListener('click', () => {
      state.origin = btn.dataset.origin;
      syncOriginButtonStyles();
      applyCatalogFilters();
    });
  }
  document.getElementById('reset-filter-btn')?.addEventListener('click', resetFilters);
  document.getElementById('empty-reset-btn')?.addEventListener('click', resetFilters);
  document.getElementById('refresh-catalog-btn')?.addEventListener('click', async () => {
    showToast('Menyegarkan katalog dari server...', 'info');
    await loadCatalog({ forceRefresh: true });
  });
  document.getElementById('load-more-btn')?.addEventListener('click', async () => {
    if (!state.lastKey) return;
    await loadCatalog({ cursorKey: state.lastKey });
  });

  // Checkout Submit (ONLY selected items!)
  const checkoutForm = document.getElementById('checkout-form');
  checkoutForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateFormAndFocusFirst(checkoutForm)) return;

    const selectedItems = getSelectedCartItems();
    if (!selectedItems.length) {
      showToast('Tidak ada produk terpilih di keranjang.', 'error');
      return;
    }

    const submitBtn = document.getElementById('chk-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memproses Pesanan...';

    try {
      const fd = new FormData(checkoutForm);
      const summary = getCartSummary(getCart());
      const custName = String(fd.get('name') || '');
      const custPhone = String(fd.get('phone') || '');
      const custAddr = String(fd.get('addr') || '');
      const payMethod = String(fd.get('pay') || 'QRIS / E-Wallet');

      const created = await submitOrder({
        uid: state.currentUser?.uid || 'guest',
        name: custName,
        phone: custPhone,
        addr: custAddr,
        pay: payMethod,
        note: String(fd.get('note') || ''),
        items: selectedItems,
        total: summary.selectedPrice
      });

      setPreferredPayment(payMethod);

      if (state.currentUser && (!state.userProfile?.addr || !state.userProfile?.phone)) {
        saveUserProfile(state.currentUser.uid, { name: custName, phone: custPhone, addr: custAddr })
          .then((prof) => {
            state.userProfile = prof;
          })
          .catch(() => {});
      }

      removeSelectedCartItems();
      syncCartBadges();
      saveMyOrderId(created.id);
      refreshNotificationsBadge();
      checkoutForm.reset();
      document.getElementById('dialog-checkout')?.close('submitted');

      state.lastCreatedOrder = created;
      state.activeOrderId = created.id;
      renderOrderSuccessModal(created);
      document.getElementById('dialog-order-success')?.showModal();
    } catch (err) {
      showToast(`Checkout gagal: ${err.message}`, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Bayar Sekarang →';
    }
  });

  // Track Order Form
  document.getElementById('track-order-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('track-order-id');
    if (!input?.value.trim()) return;
    await startTrackingOrder(input.value.trim());
  });

  // Admin Sub-nav & Jump Buttons
  for (const btn of document.querySelectorAll('.admin-subnav-btn')) {
    btn.addEventListener('click', () => switchAdminSubPage(btn.dataset.adminPage));
  }
  for (const btn of document.querySelectorAll('[data-admin-jump]')) {
    btn.addEventListener('click', () => switchAdminSubPage(btn.dataset.adminJump));
  }

  // Admin Live Preview & Quick Categories
  const admOrigin = document.getElementById('adm-origin');
  const admCountry = document.getElementById('adm-country');
  const admEtd = document.getElementById('adm-etd');
  admOrigin?.addEventListener('change', () => {
    if (admOrigin.value === 'lokal') {
      admCountry.value = 'Indonesia';
      admEtd.value = '2–3 hari';
    } else {
      if (admCountry.value === 'Indonesia') admCountry.value = 'Jepang';
      admEtd.value = '7–14 hari';
    }
    updateAdminLivePreview();
  });

  for (const chip of document.querySelectorAll('[data-quick-cat]')) {
    chip.addEventListener('click', () => {
      const catInput = document.getElementById('adm-category');
      if (catInput) {
        catInput.value = chip.dataset.quickCat;
        updateAdminLivePreview();
      }
    });
  }

  const adminForm = document.getElementById('admin-product-form');
  adminForm?.addEventListener('input', updateAdminLivePreview);
  adminForm?.addEventListener('reset', () => setTimeout(updateAdminLivePreview, 0));
  adminForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.isAdmin || !validateFormAndFocusFirst(adminForm)) return;

    const btn = document.getElementById('adm-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
    try {
      const fd = new FormData(adminForm);
      const created = await saveProductAtomic({
        n: String(fd.get('n') || ''),
        p: Number(fd.get('p')),
        stock: Number(fd.get('stock')),
        o: String(fd.get('o') || 'lokal'),
        c: String(fd.get('c') || 'Indonesia'),
        cat: String(fd.get('cat') || 'Lainnya'),
        etd: String(fd.get('etd') || ''),
        img: String(fd.get('img') || ''),
        spec: String(fd.get('spec') || ''),
        desc: String(fd.get('desc') || '')
      });

      state.products = [created, ...state.products.filter((p) => p.id !== created.id)];
      applyCatalogFilters();
      refreshCategoriesView();
      renderAdminProductsFiltered();
      adminForm.reset();
      admCountry.value = 'Indonesia';
      admEtd.value = '2–3 hari';
      updateAdminLivePreview();
      showToast(`Produk "${created.n}" berhasil diterbitkan!`, 'success');
    } catch (err) {
      showToast(`Gagal menyimpan produk: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan & Terbitkan Produk';
    }
  });

  // Admin Edit Image Preview
  document.getElementById('edit-prod-img')?.addEventListener('input', (e) => {
    const img = document.getElementById('edit-prod-preview-img');
    if (img) img.src = e.target.value.trim() ? safeImageUrl(e.target.value.trim()) : './assets/logo.png';
  });

  // Admin Products Filter & Refresh
  document.getElementById('admin-product-search')?.addEventListener('input', (e) => {
    state.adminProductQuery = e.target.value;
    renderAdminProductsFiltered();
  });
  document.getElementById('admin-product-origin-filter')?.addEventListener('change', (e) => {
    state.adminProductOrigin = e.target.value;
    renderAdminProductsFiltered();
  });
  document.getElementById('admin-product-sort')?.addEventListener('change', (e) => {
    state.adminProductSort = e.target.value;
    renderAdminProductsFiltered();
  });
  document.getElementById('admin-refresh-products-btn')?.addEventListener('click', async () => {
    await loadCatalog({ forceRefresh: true });
    showToast('Daftar produk diperbarui.', 'info');
  });
  document.getElementById('admin-load-more-products-btn')?.addEventListener('click', async () => {
    if (!state.lastKey) return;
    await loadCatalog({ cursorKey: state.lastKey });
  });

  // Admin Delete Confirm
  document.getElementById('confirm-delete-yes-btn')?.addEventListener('click', async () => {
    const target = state.pendingDeleteProduct;
    state.pendingDeleteProduct = null;
    document.getElementById('dialog-confirm-delete')?.close('confirm');
    if (target) await handleAdminDeleteProduct(target);
  });

  // Admin Edit Submit
  const editProductForm = document.getElementById('edit-product-form');
  editProductForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.isAdmin || !validateFormAndFocusFirst(editProductForm)) return;

    const btn = document.getElementById('edit-prod-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
    try {
      const fd = new FormData(editProductForm);
      const existingId = String(fd.get('id') || '').trim();
      if (!existingId) return;

      const updated = await saveProductAtomic(
        {
          n: String(fd.get('n') || ''),
          p: Number(fd.get('p')),
          stock: Number(fd.get('stock')),
          o: String(fd.get('o') || 'lokal'),
          c: String(fd.get('c') || 'Indonesia'),
          cat: String(fd.get('cat') || 'Lainnya'),
          etd: String(fd.get('etd') || ''),
          img: String(fd.get('img') || ''),
          spec: String(fd.get('spec') || ''),
          desc: String(fd.get('desc') || '')
        },
        existingId
      );

      state.products = state.products.map((p) => (p.id === existingId ? updated : p));
      applyCatalogFilters();
      refreshCategoriesView();
      renderAdminProductsFiltered();
      document.getElementById('dialog-edit-product')?.close('saved');
      showToast(`Perubahan "${updated.n}" berhasil disimpan!`, 'success');
    } catch (err) {
      showToast(`Gagal memperbarui produk: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Perubahan';
    }
  });

  // Admin Orders Search, Filter & Export
  document.getElementById('admin-order-status-filter')?.addEventListener('change', (e) => {
    state.adminOrderStatusFilter = e.target.value;
    renderAdminOrders(
      state.adminOrdersCache,
      { onStatusChange: handleAdminOrderStatus, onCopyDetail: handleCopyOrderDetail },
      { statusFilter: state.adminOrderStatusFilter, queryText: state.adminOrderQuery }
    );
  });
  document.getElementById('admin-order-search')?.addEventListener('input', (e) => {
    state.adminOrderQuery = e.target.value;
    renderAdminOrders(
      state.adminOrdersCache,
      { onStatusChange: handleAdminOrderStatus, onCopyDetail: handleCopyOrderDetail },
      { statusFilter: state.adminOrderStatusFilter, queryText: state.adminOrderQuery }
    );
  });
  document.getElementById('admin-export-orders-csv-btn')?.addEventListener('click', exportOrdersToCSV);
  document.getElementById('dash-export-csv-btn')?.addEventListener('click', exportOrdersToCSV);

  // Admin Seed Sample Products
  document.getElementById('seed-sample-btn')?.addEventListener('click', async () => {
    if (!state.isAdmin) return;
    try {
      const res = await seedSampleCatalogToFirebase();
      await loadCatalog({ forceRefresh: true });
      showToast(`${res.count} produk contoh berhasil dimuat (${res.mode}).`, 'success');
    } catch (err) {
      showToast(`Gagal mengisi produk contoh: ${err.message}`, 'error');
    }
  });

  // Admin System Diagnostics Actions
  document.getElementById('sys-force-sync-btn')?.addEventListener('click', async () => {
    await loadCatalog({ forceRefresh: true });
    refreshAdminSystemStats();
    showToast('Sinkronisasi katalog selesai.', 'success');
  });
  document.getElementById('sys-clear-cache-btn')?.addEventListener('click', () => {
    clearCachedCatalog();
    clearDetailCache();
    refreshAdminSystemStats();
    showToast('Cache katalog & detail lokal dibersihkan.', 'info');
  });
  document.getElementById('sys-export-catalog-btn')?.addEventListener('click', exportCatalogToJSON);

  // Kunci zoom cubit di seluler
  document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });

  // Sync saat tab kembali aktif
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.activeTab === 'catalog') {
      loadCatalog();
    }
  });

  // Cleanup & bfcache listener
  window.addEventListener('pagehide', () => stopRealtimeListeners({ includeCatalog: true }));
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    startCatalogVersionListener();
    if (state.activeTab === 'orders' && state.activeOrderId) {
      startTrackingOrder(state.activeOrderId);
    } else if (
      state.activeTab === 'admin' &&
      state.isAdmin &&
      (state.adminSubPage === 'orders' || state.adminSubPage === 'dashboard')
    ) {
      switchAdminSubPage(state.adminSubPage);
    }
  });
}

async function init() {
  runSplashScreen();
  setAdminNavVisibility(false);
  initDialogSystem();
  initFormValidationSync();
  setupConnectionBanner();
  syncCartBadges();
  syncPreferredPaymentRadios();
  refreshNotificationsBadge();
  initHeroCarousel();
  initFlashSaleTimer();
  bindEvents();
  registerServiceWorker();

  // Pantau status autentikasi Firebase
  observeAuthState(async (user) => {
    const token = ++authChangeToken;
    const prevUid = state.currentUser?.uid || null;
    state.currentUser = user;
    renderHeaderAccountState(user);

    if (!user || user.uid !== prevUid) {
      state.userProfile = null;
    }

    const isAdmin = user ? await checkUserAdminAccess(user) : false;
    if (token !== authChangeToken) return;

    state.isAdmin = isAdmin;
    setAdminNavVisibility(state.isAdmin);
    if (state.isAdmin) {
      renderAdminProductsFiltered();
      refreshAdminSystemStats();
    }

    if (!state.isAdmin && state.activeTab === 'admin') {
      await switchTab('catalog');
    }

    if (user) {
      let profile = null;
      try {
        profile = await fetchUserProfile(user.uid);
      } catch {
        profile = null;
      }
      if (token !== authChangeToken) return;
      state.userProfile = profile;

      if (state.activeTab === 'account') {
        renderAccountView(user, state.userProfile, state.isAdmin);
        await loadMyAccountOrders();
      } else if (
        state.activeTab === 'admin' &&
        state.isAdmin &&
        (state.adminSubPage === 'orders' || state.adminSubPage === 'dashboard') &&
        !adminOrdersUnsub
      ) {
        await switchAdminSubPage(state.adminSubPage);
      }
    } else {
      state.userProfile = null;
      state.adminOrdersCache = [];
      renderAccountOrdersList([], () => {});
      if (state.activeTab === 'account') {
        renderAccountView(null, null, false);
      }
    }
  }).catch(() => {});

  await loadCatalog();
  startCatalogVersionListener();
}

init();
