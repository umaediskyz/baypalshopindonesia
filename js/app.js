import {
  checkUserAdminAccess,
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
  clearCart,
  filterAndSortProducts,
  getCart,
  getCartSummary,
  getCatalogCacheAgeLabel,
  getMyOrderIds,
  removeFromCart,
  saveMyOrderId,
  updateCartItemQty
} from './store.js';
import {
  announceSR,
  initDialogSystem,
  initFormValidationSync,
  renderAccountOrdersList,
  renderAccountView,
  renderAdminOrders,
  renderAdminProducts,
  renderCartModal,
  renderCategoryPills,
  renderCheckoutSummary,
  renderHeaderAccountState,
  renderProductDetailContent,
  renderProductDetailLoading,
  renderProductGrid,
  renderRecentOrderPills,
  renderTrackedOrder,
  setAdminNavVisibility,
  showToast,
  validateFormAndFocusFirst
} from './ui.js';

const state = {
  activeTab: 'catalog',
  adminSubPage: 'add',
  products: [],
  lastKey: null,
  hasMore: false,
  origin: 'all',
  category: 'Semua',
  queryText: '',
  sort: 'default',
  adminProductQuery: '',
  adminProductOrigin: 'all',
  adminOrderStatusFilter: 'all',
  adminOrdersCache: [],
  pendingDeleteProduct: null,
  activeOrderId: null,
  currentUser: null,
  userProfile: null,
  isAdmin: false,
  authMode: 'login'
};

// Handle unsubscribe listener real-time (onValue) agar selalu dimatikan saat halaman/tab ditinggalkan
let adminOrdersUnsub = null;
let singleOrderUnsub = null;
let catalogVersionUnsub = null;
let adminOrdersSubToken = 0;
let singleOrderSubToken = 0;
let catalogVersionSubToken = 0;
let authChangeToken = 0;
let catalogRefreshInFlight = false;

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
      () => {
        // Jangan ganggu pengguna jika listener versi ringan sementara terputus
      }
    );
    if (token !== catalogVersionSubToken) {
      if (typeof unsub === 'function') unsub();
      return;
    }
    catalogVersionUnsub = unsub;
  } catch {
    // Abaikan jika gagal menyambungkan listener versi saat offline
  }
}

function updateListenerBadge(elementId, active) {
  const badge = document.getElementById(elementId);
  if (!badge) return;
  const dot = badge.querySelector('span');
  if (active) {
    badge.className =
      'inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 shadow-sm';
    if (dot) dot.className = 'h-2 w-2 rounded-full bg-emerald-500 animate-pulse';
    badge.lastChild.textContent = 'Listener onValue aktif';
  } else {
    badge.className =
      'inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600';
    if (dot) dot.className = 'h-2 w-2 rounded-full bg-slate-400';
    badge.lastChild.textContent = 'Listener nonaktif';
  }
}

/* ==========================================================================
   Splash Screen (1x per sesi via sessionStorage)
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
  const visibleDuration = prefersReduced ? 350 : 1250;
  const fadeDuration = prefersReduced ? 200 : 560;

  setTimeout(() => {
    splash.classList.add('is-leaving');
    setTimeout(() => {
      root.classList.remove('baypall-splash-pending');
    }, fadeDuration);
  }, visibleDuration);
}

/* ==========================================================================
   Navigasi Tab & Manajemen Listener Real-time
   ========================================================================== */
async function switchTab(tabName) {
  if (!['catalog', 'orders', 'account', 'admin'].includes(tabName)) return;
  if (tabName === 'admin' && !state.isAdmin) return;
  state.activeTab = tabName;

  // Matikan semua onValue listener pesanan sebelumnya saat pindah view
  stopRealtimeListeners();

  document.getElementById('view-catalog').hidden = tabName !== 'catalog';
  document.getElementById('view-orders').hidden = tabName !== 'orders';
  document.getElementById('view-account').hidden = tabName !== 'account';
  document.getElementById('view-admin').hidden = tabName !== 'admin';

  // Update desktop & mobile nav state
  for (const btn of document.querySelectorAll('.nav-tab-btn')) {
    const active = btn.dataset.navTab === tabName;
    btn.className = active
      ? 'nav-tab-btn rounded-xl px-4 py-2 text-sm font-semibold text-teal-800 bg-teal-50 transition'
      : 'nav-tab-btn rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition';
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }

  for (const btn of document.querySelectorAll('.mobile-nav-btn')) {
    const active = btn.dataset.navTab === tabName;
    btn.className = active
      ? 'mobile-nav-btn flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold text-teal-700'
      : 'mobile-nav-btn flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold text-slate-600';
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  }

  if (tabName === 'admin') {
    await switchAdminSubPage(state.adminSubPage || 'add');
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
    renderAccountView(state.currentUser, state.userProfile);
    if (state.currentUser) {
      await loadMyAccountOrders();
    }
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
   Katalog, Filter Client-Side, & Pagination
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

    if (state.isAdmin) {
      renderAdminProductsFiltered();
    }
  } catch (err) {
    showToast(`Gagal memuat katalog: ${err.message}`, 'error');
  } finally {
    if (isInitialOrRefresh) catalogRefreshInFlight = false;
  }
}

async function switchAdminSubPage(page) {
  if (!['add', 'products', 'orders'].includes(page) || !state.isAdmin) return;
  state.adminSubPage = page;

  // Matikan listener onValue pesanan bila Admin tidak sedang di halaman Pantau Pemesanan
  if (page !== 'orders') {
    adminOrdersSubToken += 1;
    if (typeof adminOrdersUnsub === 'function') {
      adminOrdersUnsub();
      adminOrdersUnsub = null;
    }
    updateListenerBadge('admin-listener-badge', false);
  }

  document.getElementById('admin-page-add').hidden = page !== 'add';
  document.getElementById('admin-page-products').hidden = page !== 'products';
  document.getElementById('admin-page-orders').hidden = page !== 'orders';

  for (const btn of document.querySelectorAll('.admin-subnav-btn')) {
    const active = btn.dataset.adminPage === page;
    btn.setAttribute('aria-pressed', String(active));
    btn.className = active
      ? 'admin-subnav-btn inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition sm:flex-none sm:text-sm'
      : 'admin-subnav-btn inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition sm:flex-none sm:text-sm';
  }

  renderAdminProductsFiltered();

  if (page === 'orders' && !adminOrdersUnsub) {
    const token = ++adminOrdersSubToken;
    updateListenerBadge('admin-listener-badge', true);
    try {
      const unsub = await subscribeAdminOrders(
        (orders) => {
          if (token !== adminOrdersSubToken || state.activeTab !== 'admin' || state.adminSubPage !== 'orders') return;
          state.adminOrdersCache = orders;
          renderAdminOrders(orders, handleAdminOrderStatus, state.adminOrderStatusFilter);
        },
        (err) => {
          if (token !== adminOrdersSubToken) return;
          updateListenerBadge('admin-listener-badge', false);
          showToast(`Gagal memantau pesanan: ${err.message}`, 'error');
        }
      );

      if (token !== adminOrdersSubToken || state.activeTab !== 'admin' || state.adminSubPage !== 'orders') {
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

function renderAdminProductsFiltered() {
  const q = state.adminProductQuery.trim().toLowerCase();
  const matched = state.products.filter((p) => {
    if (state.adminProductOrigin !== 'all' && p.o !== state.adminProductOrigin) return false;
    if (q) {
      const hay = `${p.id} ${p.n} ${p.cat} ${p.c}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  renderAdminProducts(
    matched,
    { onEdit: requestAdminEditProduct, onDelete: requestAdminDeleteProduct },
    { totalCount: state.products.length }
  );

  const loadMoreAdminBtn = document.getElementById('admin-load-more-products-btn');
  if (loadMoreAdminBtn) loadMoreAdminBtn.hidden = !state.hasMore;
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

function updateCacheStatusUI(fromCache) {
  const elStatus = document.getElementById('cache-status-text');
  if (!elStatus) return;
  elStatus.textContent = fromCache ? getCatalogCacheAgeLabel() : 'Baru disinkronkan';
}

function applyCatalogFilters() {
  const categories = ['Semua', ...new Set(state.products.map((p) => p.cat).filter(Boolean))];
  if (!categories.includes(state.category)) state.category = 'Semua';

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
    onSelectProduct: openProductDetail,
    onQuickAdd: (product) => handleAddToCart(product, 1)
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

function resetFilters() {
  state.origin = 'all';
  state.category = 'Semua';
  state.queryText = '';
  state.sort = 'default';
  document.getElementById('search-input').value = '';
  document.getElementById('sort-select').value = 'default';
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
          ? 'origin-pill inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition sm:text-sm'
          : origin === 'global'
            ? 'origin-pill inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition sm:text-sm'
            : 'origin-pill min-h-[42px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm transition sm:text-sm';
    } else {
      btn.className =
        'origin-pill inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition sm:text-sm';
    }
  }
}

/* ==========================================================================
   Modal Detail Produk, Keranjang, & Checkout
   ========================================================================== */
async function openProductDetail(product) {
  const dlg = document.getElementById('dialog-product');
  if (!dlg) return;
  renderProductDetailLoading(product);
  dlg.showModal();

  try {
    const detail = await fetchProductDetail(product.id);
    renderProductDetailContent(product, detail, (prod, qty) => {
      handleAddToCart(prod, qty);
      dlg.close('added');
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
  const cart = getCart();
  if (!cart.length) {
    showToast('Keranjang belanja masih kosong.', 'info');
    return;
  }
  const summary = getCartSummary(cart);
  renderCheckoutSummary(cart, summary);

  // Auto-fill profil pengguna yang sudah login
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
  dlg.showModal();
  nameInput?.focus();
}

/* ==========================================================================
   Autentikasi & Manajemen Akun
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

  if (titleEl) titleEl.textContent = isReg ? 'Daftar Akun Baypall' : 'Masuk ke Baypall';
  if (loginTab) {
    loginTab.setAttribute('aria-pressed', String(!isReg));
    loginTab.className = !isReg
      ? 'min-h-[40px] rounded-lg bg-white text-xs font-bold text-slate-900 shadow-sm'
      : 'min-h-[40px] rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900';
  }
  if (regTab) {
    regTab.setAttribute('aria-pressed', String(isReg));
    regTab.className = isReg
      ? 'min-h-[40px] rounded-lg bg-white text-xs font-bold text-slate-900 shadow-sm'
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
   Admin Handlers
   ========================================================================== */
async function handleAdminOrderStatus(orderId, newStatus) {
  if (!state.isAdmin) return;
  try {
    await updateOrderStatus(orderId, newStatus);
    showToast(`Status ${orderId} diubah menjadi ${newStatus}.`, 'success');
    if (!isLiveMode() && state.activeTab === 'admin' && state.adminSubPage === 'orders') {
      const unsub = await subscribeAdminOrders((orders) => {
        state.adminOrdersCache = orders;
        renderAdminOrders(orders, handleAdminOrderStatus, state.adminOrderStatusFilter);
      });
      if (typeof unsub === 'function') unsub();
    }
  } catch (err) {
    // Kembalikan tampilan dropdown ke status asli di cache/server bila pembaruan gagal
    if (state.activeTab === 'admin' && state.adminSubPage === 'orders') {
      renderAdminOrders(state.adminOrdersCache, handleAdminOrderStatus, state.adminOrderStatusFilter);
    }
    showToast(`Gagal mengubah status: ${err.message}`, 'error');
  }
}

async function handleAdminDeleteProduct(product) {
  if (!state.isAdmin || !product) return;
  try {
    await removeProductAtomic(product.id);
    state.products = state.products.filter((p) => p.id !== product.id);
    applyCatalogFilters();
    renderAdminProductsFiltered();
    showToast(`Produk "${product.n}" berhasil dihapus.`, 'info');
  } catch (err) {
    showToast(`Gagal menghapus produk: ${err.message}`, 'error');
  }
}

/* ==========================================================================
   Event Wiring & Initialization
   ========================================================================== */
function setupConnectionBanner() {
  const live = isLiveMode();
  const badge = document.getElementById('connection-badge');
  const badgeText = document.getElementById('connection-badge-text');
  const demoBanner = document.getElementById('demo-notice-banner');

  if (live) {
    if (badge) {
      badge.className =
        'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800';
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
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Abaikan jika SW gagal didaftarkan di lingkungan tertentu
    });
  }
}

function bindEvents() {
  document.getElementById('brand-home-btn')?.addEventListener('click', () => switchTab('catalog'));

  for (const btn of document.querySelectorAll('[data-nav-tab]')) {
    btn.addEventListener('click', () => switchTab(btn.dataset.navTab));
  }

  document.getElementById('open-cart-header-btn')?.addEventListener('click', openCartModal);
  document.getElementById('open-cart-mobile-btn')?.addEventListener('click', openCartModal);

  // Header Account Button & Account View Controls
  document.getElementById('header-account-btn')?.addEventListener('click', () => {
    if (state.currentUser) {
      switchTab('account');
    } else {
      openAuthModal('login');
    }
  });
  document.getElementById('account-open-login-btn')?.addEventListener('click', () => openAuthModal('login'));
  document.getElementById('account-google-quick-btn')?.addEventListener('click', handleGoogleLogin);
  document.getElementById('auth-google-btn')?.addEventListener('click', handleGoogleLogin);
  document.getElementById('auth-mode-login')?.addEventListener('click', () => setAuthModalMode('login'));
  document.getElementById('auth-mode-register')?.addEventListener('click', () => setAuthModalMode('register'));

  // Toggle Show/Hide Password
  const togglePwdBtn = document.getElementById('auth-toggle-pwd-btn');
  const authPwdInput = document.getElementById('auth-password');
  togglePwdBtn?.addEventListener('click', () => {
    if (!authPwdInput) return;
    const isVisible = authPwdInput.type === 'text';
    authPwdInput.type = isVisible ? 'password' : 'text';
    togglePwdBtn.setAttribute('aria-pressed', String(!isVisible));
    togglePwdBtn.setAttribute('aria-label', isVisible ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi');
    togglePwdBtn.textContent = isVisible ? 'Tampilkan' : 'Sembunyikan';
  });

  // Reset Password
  document.getElementById('auth-forgot-btn')?.addEventListener('click', async () => {
    const emailInput = document.getElementById('auth-email');
    if (!emailInput?.value.trim() || !emailInput.checkValidity()) {
      emailInput?.focus();
      showToast('Masukkan alamat email Anda terlebih dahulu untuk reset kata sandi.', 'info');
      return;
    }
    try {
      await sendResetPassword(emailInput.value.trim());
      showToast('Tautan reset kata sandi telah dikirim ke email Anda.', 'success');
    } catch (err) {
      showToast(translateAuthError(err), 'error');
    }
  });

  // Submit Login / Register Form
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
        showToast('Akun berhasil dibuat! Email verifikasi telah dikirim.', 'success');
      } else {
        await signInWithEmail({ email, password });
        showToast('Selamat datang kembali di Baypall!', 'success');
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

  // Account Actions (Logout, Resend Verify, Copy UID, Save Profile, Refresh Orders)
  document.getElementById('account-copy-uid-btn')?.addEventListener('click', async () => {
    const uid = state.currentUser?.uid;
    if (!uid) return;
    try {
      await navigator.clipboard.writeText(uid);
      showToast('ID Akun (UID) disalin ke clipboard.', 'success');
    } catch {
      showToast(`UID Anda: ${uid}`, 'info');
    }
  });

  document.getElementById('account-logout-btn')?.addEventListener('click', async () => {
    await signOutUser();
    showToast('Anda telah keluar dari akun.', 'info');
  });

  document.getElementById('account-resend-verify-btn')?.addEventListener('click', async () => {
    try {
      await resendVerificationEmail();
      showToast('Email verifikasi telah dikirim ulang. Cek kotak masuk / spam.', 'success');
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

  // Filter & Search client-side (0 Firebase reads)
  document.getElementById('filter-form')?.addEventListener('submit', (e) => e.preventDefault());
  document.getElementById('search-input')?.addEventListener('input', (e) => {
    state.queryText = e.target.value;
    applyCatalogFilters();
  });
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

  // Form Checkout
  const checkoutForm = document.getElementById('checkout-form');
  checkoutForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateFormAndFocusFirst(checkoutForm)) return;

    const cart = getCart();
    if (!cart.length) {
      showToast('Keranjang belanja kosong.', 'error');
      return;
    }

    const submitBtn = document.getElementById('chk-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Mengirim Pesanan...';

    try {
      const fd = new FormData(checkoutForm);
      const summary = getCartSummary(cart);
      const custName = String(fd.get('name') || '');
      const custPhone = String(fd.get('phone') || '');
      const custAddr = String(fd.get('addr') || '');

      const created = await submitOrder({
        uid: state.currentUser?.uid || 'guest',
        name: custName,
        phone: custPhone,
        addr: custAddr,
        pay: String(fd.get('pay') || 'QRIS / E-Wallet'),
        note: String(fd.get('note') || ''),
        items: cart,
        total: summary.totalPrice
      });

      // Simpan otomatis ke profil jika user sudah login dan profilnya masih kosong
      if (state.currentUser && (!state.userProfile?.addr || !state.userProfile?.phone)) {
        saveUserProfile(state.currentUser.uid, {
          name: custName,
          phone: custPhone,
          addr: custAddr
        })
          .then((prof) => {
            state.userProfile = prof;
          })
          .catch(() => {});
      }

      clearCart();
      syncCartBadges([]);
      saveMyOrderId(created.id);
      checkoutForm.reset();
      document.getElementById('dialog-checkout').close('submitted');

      showToast(`Pesanan ${created.id} berhasil dikirim!`, 'success');
      state.activeOrderId = created.id;
      await switchTab('orders');
    } catch (err) {
      showToast(`Checkout gagal: ${err.message}`, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Kirim Pesanan';
    }
  });

  // Track Order Form
  document.getElementById('track-order-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('track-order-id');
    if (!input?.value.trim()) return;
    await startTrackingOrder(input.value.trim());
  });

  // Admin: otomatis sesuaikan negara & estimasi saat asal produk diubah
  const admOrigin = document.getElementById('adm-origin');
  const admCountry = document.getElementById('adm-country');
  const admEtd = document.getElementById('adm-etd');
  admOrigin?.addEventListener('change', () => {
    if (admOrigin.value === 'lokal') {
      admCountry.value = 'Indonesia';
      admEtd.value = '2–4 hari';
    } else {
      if (admCountry.value === 'Indonesia') admCountry.value = 'Jepang';
      admEtd.value = '7–14 hari';
    }
  });

  // Admin: Submit Produk Baru
  const adminForm = document.getElementById('admin-product-form');
  adminForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.isAdmin) return;
    if (!validateFormAndFocusFirst(adminForm)) return;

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
      renderAdminProductsFiltered();
      adminForm.reset();
      admCountry.value = 'Indonesia';
      admEtd.value = '2–4 hari';
      showToast(`Produk "${created.n}" berhasil disimpan!`, 'success');
    } catch (err) {
      showToast(`Gagal menyimpan produk: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Produk';
    }
  });

  // Admin: Sub-Navigasi Halaman Terpisah (Tambah Produk | Kelola & Hapus | Pantau Pemesanan)
  for (const btn of document.querySelectorAll('.admin-subnav-btn')) {
    btn.addEventListener('click', () => switchAdminSubPage(btn.dataset.adminPage));
  }

  // Admin: Filter & Refresh Halaman Kelola/Hapus Produk
  document.getElementById('admin-product-search')?.addEventListener('input', (e) => {
    state.adminProductQuery = e.target.value;
    renderAdminProductsFiltered();
  });
  document.getElementById('admin-product-origin-filter')?.addEventListener('change', (e) => {
    state.adminProductOrigin = e.target.value;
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

  // Admin: Konfirmasi Hapus Produk Dialog
  document.getElementById('confirm-delete-yes-btn')?.addEventListener('click', async () => {
    const target = state.pendingDeleteProduct;
    state.pendingDeleteProduct = null;
    document.getElementById('dialog-confirm-delete')?.close('confirm');
    if (target) {
      await handleAdminDeleteProduct(target);
    }
  });

  // Admin: Simpan Edit Produk
  const editProductForm = document.getElementById('edit-product-form');
  editProductForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.isAdmin) return;
    if (!validateFormAndFocusFirst(editProductForm)) return;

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

  // Admin: Filter Status di Halaman Pantau Pemesanan
  document.getElementById('admin-order-status-filter')?.addEventListener('change', (e) => {
    state.adminOrderStatusFilter = e.target.value;
    renderAdminOrders(state.adminOrdersCache, handleAdminOrderStatus, state.adminOrderStatusFilter);
  });

  // Admin: Seed 14 Produk Contoh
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

  // Kunci zoom cubit (pinch-zoom) & double-tap zoom di perangkat seluler (termasuk iOS Safari)
  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false }
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false }
  );
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });

  // Sinkronkan versi katalog ringan saat pengguna kembali membuka tab
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.activeTab === 'catalog') {
      loadCatalog();
    }
  });

  // Wajib lepas semua listener onValue saat halaman ditinggalkan
  window.addEventListener('pagehide', () => stopRealtimeListeners({ includeCatalog: true }));

  // Pulihkan listener real-time bila halaman dikembalikan dari bfcache browser
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    startCatalogVersionListener();
    if (state.activeTab === 'orders' && state.activeOrderId) {
      startTrackingOrder(state.activeOrderId);
    } else if (state.activeTab === 'admin' && state.isAdmin && state.adminSubPage === 'orders') {
      switchAdminSubPage('orders');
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
  bindEvents();
  registerServiceWorker();

  // Pantau status autentikasi Firebase (tersimpan lokal di IndexedDB, 0 RTDB read)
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
        renderAccountView(user, state.userProfile);
        await loadMyAccountOrders();
      } else if (
        state.activeTab === 'admin' &&
        state.isAdmin &&
        state.adminSubPage === 'orders' &&
        !adminOrdersUnsub
      ) {
        await switchAdminSubPage('orders');
      }
    } else {
      state.userProfile = null;
      state.adminOrdersCache = [];
      renderAccountOrdersList([], () => {});
      if (state.activeTab === 'account') {
        renderAccountView(null, null);
      }
    }
  }).catch(() => {
    // Tetap biarkan katalog berjalan jika Firebase Auth gagal dimuat (mis. offline)
  });

  await loadCatalog();
  // Mulai listener real-time ringan (~13 byte) setelah pemuatan awal selesai agar tidak dobel baca
  startCatalogVersionListener();
}

init();
