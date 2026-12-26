const FALLBACK_IMG = './assets/logo.png';

/**
 * Validasi URL gambar agar hanya mengizinkan https://, http://, atau asset lokal ./assets/.
 */
export function safeImageUrl(url) {
  if (typeof url !== 'string') return FALLBACK_IMG;
  const trimmed = url.trim();
  if (trimmed.startsWith('./assets/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // URL tidak valid
  }
  return FALLBACK_IMG;
}

export function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);
}

export function formatDateTime(ts) {
  if (!ts) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(ts));
}

function normalizeOrderItems(items) {
  if (Array.isArray(items)) return items.filter(Boolean);
  if (items && typeof items === 'object') return Object.values(items).filter(Boolean);
  return [];
}

/**
 * Helper aman membangun elemen DOM tanpa HTML string injection.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(props)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className') node.className = val;
    else if (key === 'textContent') node.textContent = val;
    else if (key === 'dataset' && typeof val === 'object') {
      Object.assign(node.dataset, val);
    } else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (key === 'checked' || key === 'disabled' || key === 'hidden' || key === 'selected') {
      node[key] = Boolean(val);
    } else {
      node.setAttribute(key, String(val));
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c) node.append(c);
  }
  return node;
}

function createProductImage(src, alt, className, lazy = true) {
  const img = el('img', {
    src: safeImageUrl(src),
    alt: alt || 'Gambar produk',
    className,
    width: 400,
    height: 400,
    loading: lazy ? 'lazy' : 'eager'
  });
  img.addEventListener('error', () => {
    if (!img.dataset.fallbackApplied) {
      img.dataset.fallbackApplied = '1';
      img.src = FALLBACK_IMG;
    }
  });
  return img;
}

function createHeartIcon(filled) {
  return svgEl(
    'svg',
    {
      viewBox: '0 0 24 24',
      class: 'h-4 w-4',
      fill: filled ? 'currentColor' : 'none',
      stroke: 'currentColor',
      'stroke-width': '2.1',
      'aria-hidden': 'true'
    },
    svgEl('path', {
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      d: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z'
    })
  );
}

function originMeta(origin, country) {
  const isGlobal = origin === 'global';
  return {
    isGlobal,
    label: isGlobal ? 'Luar Negeri' : 'Lokal',
    fullLabel: isGlobal ? `Luar Negeri • ${country || 'Impor'}` : `Lokal • ${country || 'Indonesia'}`,
    badgeClass: isGlobal
      ? 'border-indigo-200 bg-indigo-50/95 text-indigo-800'
      : 'border-emerald-200 bg-emerald-50/95 text-emerald-800',
    dotClass: isGlobal ? 'bg-indigo-500' : 'bg-emerald-500'
  };
}

function statusBadgeClass(status) {
  const map = {
    Menunggu: 'bg-amber-100 text-amber-900 border-amber-200',
    Diproses: 'bg-sky-100 text-sky-900 border-sky-200',
    Dikirim: 'bg-indigo-100 text-indigo-900 border-indigo-200',
    Selesai: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    Dibatalkan: 'bg-rose-100 text-rose-900 border-rose-200'
  };
  return map[status] || 'bg-slate-100 text-slate-800 border-slate-200';
}

function hashSeed(str) {
  let h = 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

function getPromoDisplay(product) {
  const seed = hashSeed(product.id || product.n);
  const discounts = [15, 20, 25, 30, 35, 40, 50];
  const pct = discounts[seed % discounts.length];
  const price = Number(product.p) || 0;
  const origPrice = Math.round((price / (1 - pct / 100)) / 1000) * 1000;
  const rating = (4.7 + (seed % 3) * 0.1).toFixed(1);
  return { pct, origPrice: Math.max(origPrice, price), rating };
}

const CATEGORY_PRESETS = [
  { key: 'Elektronik', label: 'Elektronik', icon: '💻', bg: 'bg-blue-50 text-blue-700' },
  { key: 'Fashion', label: 'Fashion', icon: '👕', bg: 'bg-slate-100 text-slate-800' },
  { key: 'Sepatu', label: 'Sepatu', icon: '👟', bg: 'bg-rose-50 text-rose-700' },
  { key: 'Rumah Tangga', label: 'Rumah & Dapur', icon: '🏠', bg: 'bg-amber-50 text-amber-700' },
  { key: 'Kecantikan', label: 'Kecantikan', icon: '✨', bg: 'bg-pink-50 text-pink-700' },
  { key: 'Olahraga', label: 'Olahraga', icon: '🏀', bg: 'bg-orange-50 text-orange-700' },
  { key: 'Kuliner', label: 'Kuliner', icon: '☕', bg: 'bg-emerald-50 text-emerald-700' },
  { key: 'Hobi & Gaming', label: 'Mainan & Hobi', icon: '🎮', bg: 'bg-indigo-50 text-indigo-700' }
];

function getCategoryVisual(catName) {
  const lower = String(catName || '').toLowerCase();
  if (lower.includes('elektronik') || lower.includes('laptop') || lower.includes('gadget')) {
    return { icon: '💻', bg: 'bg-blue-50 text-blue-700' };
  }
  if (lower.includes('fashion') || lower.includes('baju') || lower.includes('pakaian')) {
    return { icon: '👕', bg: 'bg-slate-100 text-slate-800' };
  }
  if (lower.includes('sepatu') || lower.includes('sneaker')) {
    return { icon: '👟', bg: 'bg-rose-50 text-rose-700' };
  }
  if (lower.includes('rumah') || lower.includes('dapur')) {
    return { icon: '🏠', bg: 'bg-amber-50 text-amber-700' };
  }
  if (lower.includes('kecan') || lower.includes('skincare') || lower.includes('herbal')) {
    return { icon: '✨', bg: 'bg-pink-50 text-pink-700' };
  }
  if (lower.includes('olahraga') || lower.includes('sport')) {
    return { icon: '🏀', bg: 'bg-orange-50 text-orange-700' };
  }
  if (lower.includes('kulin') || lower.includes('coffe') || lower.includes('kopi') || lower.includes('makan')) {
    return { icon: '☕', bg: 'bg-emerald-50 text-emerald-700' };
  }
  if (lower.includes('hobi') || lower.includes('game') || lower.includes('mainan')) {
    return { icon: '🎮', bg: 'bg-indigo-50 text-indigo-700' };
  }
  return { icon: '🛍️', bg: 'bg-rose-50 text-rose-700' };
}

/* ==========================================================================
   Toast & Screen Reader Announcer
   ========================================================================== */
let toastTimer = null;

export function showToast(message, variant = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const colors =
    variant === 'error'
      ? 'border-rose-500/40 bg-[#991b1b] text-white'
      : variant === 'info'
        ? 'border-slate-700 bg-[#0b0f19] text-white'
        : 'border-emerald-500/40 bg-[#065f46] text-white';

  const card = el(
    'div',
    {
      role: 'status',
      className: `pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-2xl ${colors}`
    },
    el('span', { textContent: message })
  );

  container.replaceChildren(card);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    container.replaceChildren();
  }, 3200);
}

export function announceSR(message) {
  const elAnnouncer = document.getElementById('sr-announcer');
  if (!elAnnouncer) return;
  elAnnouncer.textContent = '';
  requestAnimationFrame(() => {
    elAnnouncer.textContent = message;
  });
}

/* ==========================================================================
   Native <dialog> Fallback & Form Validation Sync
   ========================================================================== */
export function initDialogSystem() {
  const dialogs = document.querySelectorAll('dialog');

  for (const dialog of dialogs) {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });
  }

  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-dialog]');
    if (!closeBtn) return;
    const dlg = document.getElementById(closeBtn.dataset.closeDialog);
    if (dlg?.open) dlg.close('cancel');
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) {
          dialog.close('backdrop');
        }
        pressedOutside = false;
      });
    }
  }
}

export function initFormValidationSync() {
  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');

  const linkError = (input, shown) => {
    const errorId = input.dataset?.error;
    if (!errorId) return;
    const ids = (input.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
    else input.removeAttribute('aria-describedby');
  };

  const dirtySet = new WeakSet();

  const syncControl = (control) => {
    if (!control.matches?.('input, select, textarea')) return;
    const isInvalid = supportsUserInvalid
      ? control.matches(':user-invalid')
      : dirtySet.has(control) && !control.validity.valid;

    if (!supportsUserInvalid && dirtySet.has(control)) {
      control.classList.toggle('user-invalid-fallback', !control.validity.valid);
    }

    control.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
    linkError(control, isInvalid);
  };

  document.querySelectorAll('input, select, textarea').forEach((elControl) => {
    elControl.setAttribute('aria-invalid', 'false');
  });

  document.addEventListener(
    'blur',
    (e) => {
      if (e.target.matches?.('input, select, textarea')) {
        dirtySet.add(e.target);
        syncControl(e.target);
      }
    },
    true
  );

  document.addEventListener('input', (e) => {
    if (e.target.matches?.('input, select, textarea') && e.target.getAttribute('aria-invalid') === 'true') {
      syncControl(e.target);
    }
  });

  document.addEventListener(
    'change',
    (e) => {
      if (e.target.matches?.('select, input[type="checkbox"], input[type="radio"]')) {
        dirtySet.add(e.target);
        syncControl(e.target);
      }
    },
    true
  );

  document.addEventListener(
    'invalid',
    (e) => {
      dirtySet.add(e.target);
      syncControl(e.target);
    },
    true
  );

  document.addEventListener(
    'reset',
    (e) => {
      setTimeout(() => {
        for (const control of e.target.elements || []) {
          control.classList?.remove('user-invalid-fallback');
          if (control.matches?.('input, select, textarea')) {
            control.setAttribute('aria-invalid', 'false');
            linkError(control, false);
          }
        }
      });
    },
    true
  );
}

export function validateFormAndFocusFirst(form) {
  const controls = Array.from(form.elements).filter((elControl) => elControl.willValidate);
  let firstInvalid = null;

  for (const control of controls) {
    if (!control.checkValidity()) {
      control.classList.add('user-invalid-fallback');
      control.setAttribute('aria-invalid', 'true');
      const errorId = control.dataset?.error;
      if (errorId) {
        const ids = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
        if (!ids.includes(errorId)) {
          ids.push(errorId);
          control.setAttribute('aria-describedby', ids.join(' '));
        }
      }
      if (!firstInvalid) firstInvalid = control;
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return false;
  }
  return true;
}

/* ==========================================================================
   Beranda: Quick Categories & Flash Sale
   ========================================================================== */
export function renderHomeQuickCategories(products, onSelectCategory) {
  const container = document.getElementById('home-quick-categories');
  if (!container) return;

  const liveCats = [...new Set(products.map((p) => p.cat).filter(Boolean))];
  const tiles = CATEGORY_PRESETS.slice(0, 7).map((preset) => {
    const matchedLive = liveCats.find((c) => c.toLowerCase() === preset.key.toLowerCase());
    return el(
      'button',
      {
        type: 'button',
        className: 'category-tile flex flex-col items-center gap-1.5 rounded-2xl p-1.5 text-center transition hover:bg-rose-50/70',
        onClick: () => onSelectCategory(matchedLive || preset.key)
      },
      el(
        'span',
        {
          className: `flex h-12 w-12 items-center justify-center rounded-2xl text-2xl shadow-sm sm:h-14 sm:w-14 ${preset.bg}`,
          'aria-hidden': 'true'
        },
        preset.icon
      ),
      el('span', { className: 'line-clamp-2 text-[11px] font-bold leading-tight text-slate-800', textContent: preset.label })
    );
  });

  tiles.push(
    el(
      'button',
      {
        type: 'button',
        className: 'category-tile flex flex-col items-center gap-1.5 rounded-2xl p-1.5 text-center transition hover:bg-slate-100',
        onClick: () => onSelectCategory('Semua', true)
      },
      el(
        'span',
        {
          className: 'flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-xl font-extrabold text-slate-700 shadow-sm sm:h-14 sm:w-14',
          'aria-hidden': 'true'
        },
        '•••'
      ),
      el('span', { className: 'text-[11px] font-bold leading-tight text-slate-800', textContent: 'Lainnya' })
    )
  );

  container.replaceChildren(...tiles);
}

export function renderFlashSaleGrid(products, wishlistIds, { onSelectProduct, onBuyNow, onToggleWishlist }) {
  const grid = document.getElementById('flash-sale-grid');
  if (!grid) return;

  const flashItems = products.slice(0, 4);
  if (!flashItems.length) {
    grid.replaceChildren(
      el('li', { className: 'w-full py-6 text-center text-xs text-slate-500 sm:col-span-4', textContent: 'Memuat penawaran Flash Sale dari Firebase...' })
    );
    return;
  }

  const wishSet = new Set(wishlistIds || []);
  const cards = flashItems.map((product) => {
    const promo = getPromoDisplay(product);
    const liked = wishSet.has(product.id);

    return el(
      'li',
      {
        className: 'product-card flex w-44 shrink-0 flex-col overflow-hidden rounded-2xl sm:w-auto'
      },
      el(
        'div',
        { className: 'relative aspect-square overflow-hidden bg-slate-100' },
        el(
          'button',
          {
            type: 'button',
            className: 'block h-full w-full',
            onClick: () => onSelectProduct(product),
            'aria-label': `Lihat ${product.n}`
          },
          createProductImage(product.img, product.n, 'h-full w-full object-cover transition duration-300 hover:scale-105', true)
        ),
        el('span', {
          className: 'absolute left-2 top-2 rounded-lg bg-[#e11d2e] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm',
          textContent: `-${promo.pct}%`
        }),
        el(
          'button',
          {
            type: 'button',
            className: 'wishlist-btn absolute right-2 top-2',
            'aria-pressed': String(liked),
            'aria-label': liked ? `Hapus ${product.n} dari wishlist` : `Simpan ${product.n} ke wishlist`,
            onClick: (e) => {
              e.stopPropagation();
              onToggleWishlist(product);
            }
          },
          createHeartIcon(liked)
        )
      ),
      el(
        'div',
        { className: 'flex flex-1 flex-col p-3' },
        el('button', {
          type: 'button',
          className: 'line-clamp-2 text-left text-xs font-bold leading-snug text-slate-900 hover:text-[#e11d2e] sm:text-sm',
          textContent: product.n,
          onClick: () => onSelectProduct(product)
        }),
        el('p', {
          className: 'tabular-nums mt-1.5 text-sm font-extrabold text-[#e11d2e] sm:text-base',
          textContent: formatRupiah(product.p)
        }),
        el(
          'div',
          { className: 'flex items-center justify-between gap-1 text-[10px]' },
          el('span', { className: 'tabular-nums text-slate-400 line-through', textContent: formatRupiah(promo.origPrice) }),
          el('span', { className: 'font-bold text-amber-500', textContent: `★ ${promo.rating}` })
        ),
        el('button', {
          type: 'button',
          className: 'btn-bay-red mt-2.5 min-h-[36px] w-full rounded-xl px-2 py-1.5 text-xs font-extrabold',
          textContent: 'Beli Sekarang',
          onClick: () => onBuyNow(product)
        })
      )
    );
  });

  grid.replaceChildren(...cards);
}

/* ==========================================================================
   Katalog, Kategori & Product Cards
   ========================================================================== */
export function renderCategoryPills(categories, activeCategory, onSelect) {
  const container = document.getElementById('category-pills');
  if (!container) return;

  const nodes = categories.map((cat) => {
    const active = cat === activeCategory;
    return el('button', {
      type: 'button',
      'aria-pressed': String(active),
      textContent: cat,
      className: active
        ? 'shrink-0 rounded-full bg-[#0b0f19] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition'
        : 'shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-[#e11d2e] transition',
      onClick: () => onSelect(cat)
    });
  });

  container.replaceChildren(...nodes);
}

function createProductCardNode(product, wishSet, { onSelectProduct, onQuickAdd, onToggleWishlist }) {
  const meta = originMeta(product.o, product.c);
  const etdText = product.etd || (meta.isGlobal ? '7–14 hari' : '2–4 hari');
  const promo = getPromoDisplay(product);
  const liked = wishSet.has(product.id);

  return el(
    'li',
    { className: 'product-card group flex flex-col overflow-hidden rounded-2xl' },
    el(
      'div',
      { className: 'relative aspect-square overflow-hidden bg-slate-100' },
      el(
        'button',
        {
          type: 'button',
          className: 'block h-full w-full',
          onClick: () => onSelectProduct(product),
          'aria-label': `Lihat detail ${product.n}`
        },
        createProductImage(product.img, product.n, 'h-full w-full object-cover transition duration-300 group-hover:scale-105', true)
      ),
      el(
        'span',
        {
          className: `absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-sm backdrop-blur-sm ${meta.badgeClass}`
        },
        el('span', { className: `h-1.5 w-1.5 rounded-full ${meta.dotClass}`, 'aria-hidden': 'true' }),
        meta.label
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'wishlist-btn absolute right-2 top-2',
          'aria-pressed': String(liked),
          'aria-label': liked ? `Hapus ${product.n} dari wishlist` : `Simpan ${product.n} ke wishlist`,
          onClick: (e) => {
            e.stopPropagation();
            onToggleWishlist(product);
          }
        },
        createHeartIcon(liked)
      )
    ),
    el(
      'div',
      { className: 'flex flex-1 flex-col p-3' },
      el('span', {
        className: 'text-[10px] font-bold uppercase tracking-wide text-slate-400',
        textContent: product.cat
      }),
      el('button', {
        type: 'button',
        className: 'mt-0.5 line-clamp-2 text-left text-xs font-bold leading-snug text-slate-900 group-hover:text-[#e11d2e] sm:text-sm',
        textContent: product.n,
        onClick: () => onSelectProduct(product)
      }),
      el('p', {
        className: 'tabular-nums mt-auto pt-2 text-sm font-extrabold text-[#e11d2e] sm:text-lg',
        textContent: formatRupiah(product.p)
      }),
      el(
        'div',
        { className: 'mt-1 flex items-center justify-between gap-1 text-[11px] text-slate-500' },
        el('span', { className: 'font-bold text-amber-500', textContent: `★ ${promo.rating}` }),
        el('span', { className: 'truncate', textContent: etdText })
      ),
      el(
        'button',
        {
          type: 'button',
          className:
            'mt-2.5 flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl bg-[#0b0f19] px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-[#e11d2e] active:scale-[0.98]',
          onClick: () => onQuickAdd(product)
        },
        '+ Keranjang'
      )
    )
  );
}

export function renderProductGrid(products, actions) {
  const grid = document.getElementById('product-grid');
  const emptyEl = document.getElementById('catalog-empty');
  if (!grid || !emptyEl) return;

  if (!products.length) {
    grid.replaceChildren();
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  const wishSet = new Set(actions.wishlistIds || []);
  grid.replaceChildren(...products.map((p) => createProductCardNode(p, wishSet, actions)));
}

export function renderCategoriesView({
  categories,
  products,
  activeCategory,
  queryText,
  wishlistIds,
  onSelectCategory,
  onSelectProduct,
  onQuickAdd,
  onToggleWishlist
}) {
  const tabStrip = document.getElementById('categories-tab-strip');
  const catGrid = document.getElementById('categories-grid');
  const prodGrid = document.getElementById('categories-product-grid');
  const titleEl = document.getElementById('cat-filtered-title');
  const countEl = document.getElementById('cat-filtered-count');
  if (!tabStrip || !catGrid || !prodGrid) return;

  const q = String(queryText || '').trim().toLowerCase();

  tabStrip.replaceChildren(
    ...categories.map((cat) => {
      const active = cat === activeCategory;
      return el('button', {
        type: 'button',
        className: active
          ? 'shrink-0 rounded-full bg-[#e11d2e] px-4 py-1.5 text-xs font-extrabold text-white shadow-sm'
          : 'shrink-0 rounded-full bg-slate-100 px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200',
        textContent: cat,
        onClick: () => onSelectCategory(cat)
      });
    })
  );

  const uniqueCats = categories.filter((c) => c !== 'Semua');
  const visibleCats = q ? uniqueCats.filter((c) => c.toLowerCase().includes(q)) : uniqueCats;

  const catCards = (visibleCats.length ? visibleCats : uniqueCats).map((cat) => {
    const count = products.filter((p) => p.cat === cat).length;
    const vis = getCategoryVisual(cat);
    const active = cat === activeCategory;
    return el(
      'button',
      {
        type: 'button',
        className: `category-tile flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center ${active ? 'is-active border-[#e11d2e]' : 'border-slate-200 bg-white'}`,
        onClick: () => onSelectCategory(cat)
      },
      el('span', { className: `flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${vis.bg}`, 'aria-hidden': 'true' }, vis.icon),
      el('span', { className: 'line-clamp-2 text-xs font-extrabold leading-tight text-slate-900', textContent: cat }),
      el('span', { className: 'text-[10px] font-semibold text-slate-500', textContent: `${count} produk` })
    );
  });

  catGrid.replaceChildren(...catCards);

  const filtered = products.filter((p) => {
    if (activeCategory && activeCategory !== 'Semua' && p.cat !== activeCategory) return false;
    if (q) {
      const hay = `${p.n} ${p.cat} ${p.c}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (titleEl) titleEl.textContent = activeCategory === 'Semua' ? 'Semua Produk' : activeCategory;
  if (countEl) countEl.textContent = `${filtered.length} produk`;

  if (!filtered.length) {
    prodGrid.replaceChildren(
      el('li', {
        className: 'col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-semibold text-slate-500',
        textContent: 'Belum ada produk yang cocok dengan kategori/pencarian ini.'
      })
    );
    return;
  }

  const wishSet = new Set(wishlistIds || []);
  prodGrid.replaceChildren(
    ...filtered.map((p) => createProductCardNode(p, wishSet, { onSelectProduct, onQuickAdd, onToggleWishlist }))
  );
}

/* ==========================================================================
   Modal Detail Produk (Dual CTA: + Keranjang & Beli Sekarang)
   ========================================================================== */
export function renderProductDetailLoading(product) {
  const titleEl = document.getElementById('dialog-product-title');
  const bodyEl = document.getElementById('dialog-product-body');
  if (!titleEl || !bodyEl) return;

  titleEl.textContent = product.n;
  bodyEl.replaceChildren(
    el(
      'div',
      { className: 'space-y-4' },
      el('div', { className: 'aspect-video w-full animate-pulse rounded-2xl bg-slate-200' }),
      el('p', { className: 'text-sm text-slate-500', textContent: 'Mengambil detail & stok produk dari Firebase...' })
    )
  );
}

export function renderProductDetailContent(product, detail, { isWishlisted, onToggleWishlist, onAddToCart, onBuyNow }) {
  const titleEl = document.getElementById('dialog-product-title');
  const bodyEl = document.getElementById('dialog-product-body');
  if (!titleEl || !bodyEl) return;

  const meta = originMeta(product.o, product.c);
  const promo = getPromoDisplay(product);
  const etdText = product.etd || (meta.isGlobal ? '7–14 hari' : '2–4 hari');
  let qty = 1;
  let liked = Boolean(isWishlisted);

  const qtyText = el('span', { className: 'tabular-nums w-8 text-center text-sm font-extrabold', textContent: '1' });

  const wishBtn = el(
    'button',
    {
      type: 'button',
      className: 'wishlist-btn absolute right-3 top-3 !h-10 !w-10',
      'aria-pressed': String(liked),
      'aria-label': liked ? 'Hapus dari wishlist' : 'Simpan ke wishlist',
      onClick: () => {
        liked = onToggleWishlist(product);
        wishBtn.setAttribute('aria-pressed', String(liked));
        wishBtn.replaceChildren(createHeartIcon(liked));
      }
    },
    createHeartIcon(liked)
  );

  titleEl.textContent = product.n;

  bodyEl.replaceChildren(
    el(
      'div',
      { className: 'space-y-4' },
      el(
        'div',
        { className: 'relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100' },
        createProductImage(product.img, product.n, 'h-full w-full object-cover', false),
        el(
          'span',
          {
            className: `absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold shadow-sm ${meta.badgeClass}`
          },
          el('span', { className: `h-2 w-2 rounded-full ${meta.dotClass}`, 'aria-hidden': 'true' }),
          meta.fullLabel
        ),
        wishBtn
      ),
      el(
        'div',
        {},
        el('div', { className: 'flex flex-wrap items-center gap-2 text-xs' },
          el('span', { className: 'font-bold text-amber-500', textContent: `★ ${promo.rating}` }),
          el('span', { className: 'text-slate-300', textContent: '•' }),
          el('span', { className: 'font-semibold text-emerald-700', textContent: `Stok: ${detail?.stock ?? '-'}` }),
          el('span', { className: 'text-slate-300', textContent: '•' }),
          el('span', { className: 'font-semibold text-slate-600', textContent: product.cat })
        ),
        el('div', { className: 'mt-1.5 flex items-baseline gap-2' },
          el('p', { className: 'tabular-nums text-2xl font-extrabold text-[#e11d2e]', textContent: formatRupiah(product.p) }),
          el('span', { className: 'tabular-nums text-xs text-slate-400 line-through', textContent: formatRupiah(promo.origPrice) }),
          el('span', { className: 'rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-[#e11d2e]', textContent: `-${promo.pct}%` })
        )
      ),
      el(
        'div',
        { className: 'rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1.5' },
        el('p', { textContent: `Asal Pengiriman: ${meta.fullLabel}` }),
        el('p', { textContent: `Estimasi Tiba: ${etdText}` }),
        detail?.spec ? el('p', { className: 'font-semibold text-slate-900', textContent: `Spesifikasi: ${detail.spec}` }) : null
      ),
      el(
        'div',
        {},
        el('h3', { className: 'text-xs font-extrabold uppercase tracking-wider text-slate-500', textContent: 'Deskripsi Produk' }),
        el('p', { className: 'mt-1.5 text-sm leading-relaxed text-slate-700', textContent: detail?.desc || 'Belum ada deskripsi tersedia.' })
      ),
      el(
        'div',
        { className: 'space-y-3 border-t border-slate-100 pt-4' },
        el(
          'div',
          { className: 'flex items-center justify-between' },
          el('span', { className: 'text-xs font-bold text-slate-600', textContent: 'Jumlah Pembelian' }),
          el(
            'div',
            { className: 'flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1' },
            el('button', {
              type: 'button',
              'aria-label': 'Kurangi jumlah',
              className: 'h-8 w-8 rounded-lg bg-white font-bold text-slate-800 shadow-sm hover:bg-slate-100',
              textContent: '−',
              onClick: () => {
                if (qty > 1) {
                  qty -= 1;
                  qtyText.textContent = String(qty);
                }
              }
            }),
            qtyText,
            el('button', {
              type: 'button',
              'aria-label': 'Tambah jumlah',
              className: 'h-8 w-8 rounded-lg bg-white font-bold text-slate-800 shadow-sm hover:bg-slate-100',
              textContent: '+',
              onClick: () => {
                if (qty < 99) {
                  qty += 1;
                  qtyText.textContent = String(qty);
                }
              }
            })
          )
        ),
        el(
          'div',
          { className: 'grid grid-cols-2 gap-2.5' },
          el('button', {
            type: 'button',
            className: 'min-h-[46px] rounded-full border-2 border-[#e11d2e] bg-rose-50 px-4 py-2.5 text-sm font-extrabold text-[#e11d2e] hover:bg-rose-100',
            textContent: '+ Keranjang',
            onClick: () => onAddToCart(product, qty)
          }),
          el('button', {
            type: 'button',
            className: 'btn-bay-red min-h-[46px] rounded-full px-4 py-2.5 text-sm font-extrabold',
            textContent: 'Beli Sekarang',
            onClick: () => onBuyNow(product, qty)
          })
        )
      )
    )
  );
}

/* ==========================================================================
   Modal Keranjang (Checkbox Pilih Semua + Subtotal Terpilih)
   ========================================================================== */
export function renderCartModal(
  cart,
  summary,
  { onToggleSelect, onToggleAll, onRemoveSelected, onUpdateQty, onRemove, onOpenCheckout }
) {
  const body = document.getElementById('dialog-cart-body');
  const footer = document.getElementById('dialog-cart-footer');
  const titleEl = document.getElementById('dialog-cart-title');
  if (!body || !footer) return;

  if (titleEl) titleEl.textContent = `Keranjang (${summary.totalItems})`;

  if (!cart.length) {
    body.replaceChildren(
      el(
        'div',
        { className: 'py-12 text-center' },
        el('p', { className: 'text-3xl', 'aria-hidden': 'true', textContent: '🛒' }),
        el('p', { className: 'mt-3 text-base font-extrabold text-slate-900', textContent: 'Keranjang masih kosong' }),
        el('p', { className: 'mt-1 text-sm text-slate-500', textContent: 'Yuk tambahkan produk favorit Anda dari Beranda atau Kategori.' })
      )
    );
    footer.replaceChildren(
      el('button', {
        type: 'button',
        'data-close-dialog': 'dialog-cart',
        className: 'btn-bay-red min-h-[46px] w-full rounded-full px-4 py-2.5 text-sm font-extrabold',
        textContent: 'Mulai Belanja'
      })
    );
    return;
  }

  const allSelected = cart.every((it) => it.selected !== false);

  const selectBar = el(
    'div',
    { className: 'mb-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs' },
    el(
      'label',
      { className: 'flex cursor-pointer items-center gap-2 font-bold text-slate-800' },
      el('input', {
        type: 'checkbox',
        className: 'bs-checkbox',
        checked: allSelected,
        onChange: (e) => onToggleAll(e.target.checked)
      }),
      `Pilih Semua (${cart.length})`
    ),
    summary.selectedCount > 0
      ? el('button', {
          type: 'button',
          className: 'font-bold text-[#e11d2e] hover:underline',
          textContent: `Hapus (${summary.selectedCount})`,
          onClick: onRemoveSelected
        })
      : null
  );

  const list = el(
    'ul',
    { className: 'space-y-3' },
    cart.map((item) => {
      const meta = originMeta(item.o, item.c);
      return el(
        'li',
        { className: 'flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm' },
        el('input', {
          type: 'checkbox',
          className: 'bs-checkbox shrink-0',
          checked: item.selected !== false,
          'aria-label': `Pilih ${item.n}`,
          onChange: () => onToggleSelect(item.id)
        }),
        createProductImage(item.img, item.n, 'h-16 w-16 shrink-0 rounded-xl bg-slate-100 object-cover border border-slate-100', false),
        el(
          'div',
          { className: 'min-w-0 flex-1' },
          el('span', { className: `inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`, textContent: meta.label }),
          el('p', { className: 'mt-0.5 truncate text-sm font-bold text-slate-900', textContent: item.n }),
          el('p', { className: 'tabular-nums text-xs font-extrabold text-[#e11d2e]', textContent: formatRupiah(item.p) }),
          el(
            'div',
            { className: 'mt-2 flex items-center justify-between' },
            el(
              'div',
              { className: 'flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5' },
              el('button', {
                type: 'button',
                'aria-label': `Kurangi ${item.n}`,
                className: 'h-7 w-7 rounded-md bg-white text-xs font-bold shadow-sm hover:bg-slate-100',
                textContent: '−',
                onClick: () => onUpdateQty(item.id, -1)
              }),
              el('span', { className: 'tabular-nums w-6 text-center text-xs font-extrabold', textContent: String(item.qty) }),
              el('button', {
                type: 'button',
                'aria-label': `Tambah ${item.n}`,
                className: 'h-7 w-7 rounded-md bg-white text-xs font-bold shadow-sm hover:bg-slate-100',
                textContent: '+',
                onClick: () => onUpdateQty(item.id, 1)
              })
            ),
            el('button', {
              type: 'button',
              className: 'text-xs font-bold text-slate-400 hover:text-[#e11d2e]',
              textContent: 'Hapus',
              onClick: () => onRemove(item.id)
            })
          )
        )
      );
    })
  );

  body.replaceChildren(selectBar, list);

  const originNote =
    summary.selectedHasLokal && summary.selectedHasGlobal
      ? 'Paket Lokal & Luar Negeri akan diproses terpisah sesuai estimasi asal.'
      : summary.selectedHasGlobal
        ? 'Pengiriman internasional (estimasi 5–15 hari kerja).'
        : 'Pengiriman domestik cepat (estimasi 1–4 hari kerja).';

  const footerNodes = [
    summary.selectedCount > 0
      ? el('p', { className: 'mb-2 text-[11px] font-medium text-slate-500', textContent: originNote })
      : null,
    el(
      'div',
      { className: 'mb-3 flex items-center justify-between' },
      el('span', { className: 'text-sm font-semibold text-slate-600', textContent: 'Total Belanja' }),
      el('span', { className: 'tabular-nums text-lg font-extrabold text-slate-900', textContent: formatRupiah(summary.selectedPrice) })
    ),
    el('button', {
      type: 'button',
      disabled: summary.selectedCount === 0,
      className: 'btn-bay-red min-h-[48px] w-full rounded-full px-4 py-3 text-sm font-extrabold',
      textContent: summary.selectedCount > 0 ? `Checkout (${summary.selectedQty}) →` : 'Pilih Produk Terlebih Dahulu',
      onClick: onOpenCheckout
    })
  ].filter(Boolean);

  footer.replaceChildren(...footerNodes);
}

export function renderCheckoutSummary(items, summary) {
  const box = document.getElementById('checkout-summary-box');
  if (!box) return;

  box.replaceChildren(
    el('p', { className: 'font-extrabold text-slate-900', textContent: `Ringkasan (${summary.selectedQty} barang dipilih)` }),
    el(
      'ul',
      { className: 'mt-2 space-y-1 text-xs text-slate-600' },
      items.map((item) =>
        el(
          'li',
          { className: 'flex justify-between gap-2' },
          el('span', { className: 'truncate', textContent: `${item.qty}× ${item.n}` }),
          el('span', { className: 'tabular-nums shrink-0 font-bold text-slate-800', textContent: formatRupiah(item.p * item.qty) })
        )
      )
    ),
    el(
      'div',
      { className: 'mt-2.5 flex justify-between border-t border-slate-200 pt-2 font-extrabold text-slate-900' },
      el('span', { textContent: 'Total Bayar' }),
      el('span', { className: 'tabular-nums text-[#e11d2e]', textContent: formatRupiah(summary.selectedPrice) })
    )
  );
}

export function renderOrderSuccessModal(order) {
  const idEl = document.getElementById('order-success-id');
  const totalEl = document.getElementById('order-success-total');
  if (idEl) idEl.textContent = order?.id || '-';
  if (totalEl) totalEl.textContent = formatRupiah(order?.total || 0);
}

export function renderNotificationsModal(notifications, readIds) {
  const listEl = document.getElementById('notifications-list');
  const badge = document.getElementById('notif-count-badge');
  if (!listEl) return;

  const readSet = new Set(readIds || []);
  const unreadCount = notifications.filter((n) => !readSet.has(n.id)).length;
  if (badge) {
    badge.hidden = unreadCount === 0;
    badge.textContent = String(unreadCount);
  }

  if (!notifications.length) {
    listEl.replaceChildren(
      el('p', { className: 'py-8 text-center text-sm text-slate-500', textContent: 'Belum ada notifikasi baru.' })
    );
    return;
  }

  listEl.replaceChildren(
    ...notifications.map((n) => {
      const unread = !readSet.has(n.id);
      return el(
        'div',
        {
          className: `rounded-2xl border p-3.5 ${unread ? 'border-rose-200 bg-rose-50/70' : 'border-slate-200 bg-white'}`
        },
        el(
          'div',
          { className: 'flex items-start justify-between gap-2' },
          el('p', { className: 'text-xs font-extrabold text-slate-900', textContent: n.title }),
          unread ? el('span', { className: 'h-2 w-2 shrink-0 rounded-full bg-[#e11d2e] mt-1', 'aria-hidden': 'true' }) : null
        ),
        el('p', { className: 'mt-1 text-xs leading-relaxed text-slate-600', textContent: n.body }),
        n.time ? el('p', { className: 'mt-1 text-[10px] font-semibold text-slate-400', textContent: n.time }) : null
      );
    })
  );
}

/* ==========================================================================
   Lacak Pesanan (4-Step Emerald Progress Timeline — Image 2)
   ========================================================================== */
export function renderRecentOrderPills(orderIds, activeOrderId, onSelect) {
  const wrap = document.getElementById('recent-orders-wrap');
  const pills = document.getElementById('recent-orders-pills');
  if (!wrap || !pills) return;

  if (!orderIds.length) {
    wrap.hidden = true;
    return;
  }

  wrap.hidden = false;
  pills.replaceChildren(
    ...orderIds.map((id) =>
      el('button', {
        type: 'button',
        className:
          id === activeOrderId
            ? 'rounded-full bg-[#e11d2e] px-3 py-1.5 font-mono text-xs font-bold text-white shadow-sm'
            : 'rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-100',
        textContent: id,
        onClick: () => onSelect(id)
      })
    )
  );
}

export function renderTrackedOrder(order, searchedId) {
  const card = document.getElementById('tracked-order-card');
  if (!card) return;

  if (!searchedId) {
    card.hidden = true;
    return;
  }

  card.hidden = false;
  if (!order) {
    card.replaceChildren(
      el(
        'div',
        { className: 'rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center' },
        el('p', { className: 'text-sm font-extrabold text-slate-800', textContent: `Pesanan ${searchedId} tidak ditemukan.` }),
        el('p', { className: 'mt-1 text-xs text-slate-500', textContent: 'Pastikan No. Pesanan sudah benar atau checkout terlebih dahulu.' })
      )
    );
    return;
  }

  const steps = ['Menunggu', 'Diproses', 'Dikirim', 'Selesai'];
  const isCanceled = order.status === 'Dibatalkan';
  const activeIdx = Math.max(0, steps.indexOf(order.status));

  const heroHeader = el(
    'div',
    { className: 'flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center' },
    el(
      'div',
      {
        className: `flex h-14 w-14 items-center justify-center rounded-full text-2xl font-extrabold text-white shadow-md ${isCanceled ? 'bg-rose-600' : 'bg-emerald-500'}`
      },
      isCanceled ? '✕' : '✓'
    ),
    el('p', {
      className: 'mt-2.5 text-lg font-extrabold text-slate-900',
      textContent: isCanceled ? 'Pesanan Dibatalkan' : `Pesanan ${order.status}`
    }),
    el('p', {
      className: 'mt-0.5 text-xs text-slate-500',
      textContent: isCanceled ? 'Hubungi layanan bantuan jika ini tidak sesuai.' : `No. Pesanan: ${order.id}`
    }),
    !isCanceled
      ? el(
          'div',
          { className: 'mt-5 grid w-full max-w-lg grid-cols-4 gap-1' },
          steps.map((st, idx) => {
            const done = idx <= activeIdx;
            return el(
              'div',
              { className: 'flex flex-col items-center gap-1.5' },
              el('div', {
                className: `flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${done ? 'bg-emerald-500 text-white shadow-sm' : 'bg-slate-200 text-slate-500'}`
              }, done ? '✓' : String(idx + 1)),
              el('span', { className: `text-[10px] font-bold ${done ? 'text-emerald-700' : 'text-slate-400'}`, textContent: st })
            );
          })
        )
      : null
  );

  card.replaceChildren(
    el(
      'div',
      { className: 'space-y-4' },
      heroHeader,
      el(
        'div',
        { className: 'rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-700 space-y-1.5' },
        el(
          'div',
          { className: 'flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100' },
          el('span', { className: 'font-mono text-sm font-extrabold text-slate-900', textContent: order.id }),
          el('span', { className: `rounded-full border px-2.5 py-0.5 font-bold ${statusBadgeClass(order.status)}`, textContent: order.status })
        ),
        el('p', { textContent: `Waktu Order: ${formatDateTime(order.ts)}` }),
        el('p', { textContent: `Penerima: ${order.name} (${order.phone})` }),
        el('p', { textContent: `Alamat: ${order.addr}` }),
        el('p', { textContent: `Pembayaran: ${order.pay || '-'}` }),
        order.note ? el('p', { textContent: `Catatan: ${order.note}` }) : null,
        el(
          'ul',
          { className: 'mt-2 space-y-1.5 border-t border-slate-100 pt-2.5' },
          normalizeOrderItems(order.items).map((it) =>
            el(
              'li',
              { className: 'flex justify-between gap-2' },
              el('span', { textContent: `${it.qty}× ${it.n} (${it.o === 'global' ? 'Luar Negeri' : 'Lokal'})` }),
              el('span', { className: 'tabular-nums font-bold text-slate-900', textContent: formatRupiah(it.p * it.qty) })
            )
          )
        ),
        el(
          'div',
          { className: 'flex justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold text-slate-900' },
          el('span', { textContent: 'Total Pesanan' }),
          el('span', { className: 'tabular-nums text-[#e11d2e]', textContent: formatRupiah(order.total) })
        )
      )
    )
  );
}

/* ==========================================================================
   Akun Pengguna & Wishlist
   ========================================================================== */
export function renderHeaderAccountState(user) {
  const avatarBox = document.getElementById('header-account-avatar');
  const label = document.getElementById('header-account-label');
  if (!avatarBox || !label) return;

  if (!user) {
    label.textContent = 'Masuk';
    avatarBox.className = 'inline-flex h-6 w-6 items-center justify-center rounded-full bg-rose-100 text-xs font-extrabold text-[#e11d2e]';
    avatarBox.textContent = '👤';
    return;
  }

  label.textContent = user.displayName || 'Akun';
  if (user.photoURL) {
    avatarBox.className = 'inline-flex h-6 w-6 overflow-hidden rounded-full bg-slate-200';
    avatarBox.replaceChildren(
      el('img', { src: safeImageUrl(user.photoURL), alt: '', className: 'h-full w-full object-cover', width: 24, height: 24 })
    );
  } else {
    avatarBox.className = 'inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#e11d2e] text-xs font-extrabold text-white';
    avatarBox.textContent = (user.displayName || user.email || 'B').charAt(0).toUpperCase();
  }
}

export function renderAccountView(user, profile, isAdmin = false) {
  const guestCard = document.getElementById('account-guest-card');
  const userPanel = document.getElementById('account-user-panel');
  if (!guestCard || !userPanel) return;

  if (!user) {
    guestCard.hidden = false;
    userPanel.hidden = true;
    return;
  }

  guestCard.hidden = true;
  userPanel.hidden = false;

  const avatarBox = document.getElementById('account-avatar-box');
  const nameEl = document.getElementById('account-user-name');
  const emailEl = document.getElementById('account-user-email');
  const uidEl = document.getElementById('account-user-uid');
  const roleBadge = document.getElementById('account-role-badge');
  const verifyBadge = document.getElementById('account-verify-badge');
  const resendBtn = document.getElementById('account-resend-verify-btn');

  if (nameEl) nameEl.textContent = user.displayName || 'Pengguna Baypallshop';
  if (emailEl) emailEl.textContent = user.email || '-';
  if (uidEl) uidEl.textContent = user.uid || '-';

  if (roleBadge) {
    roleBadge.className = isAdmin
      ? 'inline-flex items-center gap-1 rounded-full bg-[#0b0f19] px-2.5 py-0.5 text-[10px] font-extrabold text-amber-400'
      : 'inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-900';
    roleBadge.textContent = isAdmin ? '👑 Admin & Seller' : '★ Premium Member';
  }

  if (avatarBox) {
    if (user.photoURL) {
      avatarBox.replaceChildren(
        el('img', { src: safeImageUrl(user.photoURL), alt: user.displayName || 'Foto profil', className: 'h-full w-full object-cover', width: 64, height: 64 })
      );
    } else {
      avatarBox.textContent = (user.displayName || user.email || 'B').charAt(0).toUpperCase();
    }
  }

  if (verifyBadge && resendBtn) {
    if (user.emailVerified) {
      verifyBadge.className = 'inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800';
      verifyBadge.textContent = '✓ Email Terverifikasi';
      resendBtn.hidden = true;
    } else {
      verifyBadge.className = 'inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900';
      verifyBadge.textContent = 'Belum Verifikasi Email';
      resendBtn.hidden = false;
    }
  }

  const profName = document.getElementById('prof-name');
  const profPhone = document.getElementById('prof-phone');
  const profAddr = document.getElementById('prof-addr');
  if (profName) profName.value = profile?.name || user.displayName || '';
  if (profPhone) profPhone.value = profile?.phone || '';
  if (profAddr) profAddr.value = profile?.addr || '';
}

export function renderAccountOrdersList(orders, onTrackOrder) {
  const container = document.getElementById('account-orders-list');
  if (!container) return;

  if (!orders.length) {
    container.replaceChildren(
      el('p', { className: 'rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500', textContent: 'Belum ada riwayat pesanan di akun ini.' })
    );
    return;
  }

  container.replaceChildren(
    ...orders.map((order) =>
      el(
        'div',
        { className: 'flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs' },
        el(
          'div',
          { className: 'min-w-0' },
          el('p', { className: 'font-mono font-extrabold text-slate-900', textContent: order.id }),
          el('p', {
            className: 'mt-0.5 text-slate-500',
            textContent: `${formatDateTime(order.ts)} • ${normalizeOrderItems(order.items).length} barang • ${formatRupiah(order.total)}`
          })
        ),
        el(
          'div',
          { className: 'flex items-center gap-2' },
          el('span', { className: `rounded-full border px-2.5 py-0.5 font-bold ${statusBadgeClass(order.status)}`, textContent: order.status }),
          el('button', {
            type: 'button',
            className: 'btn-bay-red rounded-full px-3.5 py-1.5 font-extrabold',
            textContent: 'Lacak',
            onClick: () => onTrackOrder(order.id)
          })
        )
      )
    )
  );
}

export function renderWishlistGrid(products, { onSelectProduct, onQuickAdd, onToggleWishlist }) {
  const grid = document.getElementById('account-wishlist-grid');
  const countEl = document.getElementById('account-wishlist-count');
  if (countEl) countEl.textContent = String(products.length);
  if (!grid) return;

  if (!products.length) {
    grid.replaceChildren(
      el('li', {
        className: 'col-span-full rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500',
        textContent: 'Belum ada produk di Wishlist. Tekan ikon ❤️ pada produk favorit Anda.'
      })
    );
    return;
  }

  const wishSet = new Set(products.map((p) => p.id));
  grid.replaceChildren(
    ...products.map((p) => createProductCardNode(p, wishSet, { onSelectProduct, onQuickAdd, onToggleWishlist }))
  );
}

export function setAdminNavVisibility(isAdmin) {
  const desktopBtn = document.getElementById('nav-admin-desktop');
  const mobileHeaderBtn = document.getElementById('header-admin-mobile-btn');
  const accountBtn = document.getElementById('account-open-admin-btn');

  if (desktopBtn) desktopBtn.hidden = !isAdmin;
  if (mobileHeaderBtn) mobileHeaderBtn.hidden = !isAdmin;
  if (accountBtn) accountBtn.hidden = !isAdmin;
}

/* ==========================================================================
   SELLER CENTER / ADMIN DASHBOARD (Image 3)
   ========================================================================== */
function buildSparklineSvg(values) {
  const safeVals = values.length >= 2 ? values : [10, 22, 18, 30, 28, 42, 38];
  const w = 320;
  const h = 58;
  const max = Math.max(...safeVals, 1);
  const pts = safeVals.map((v, i) => {
    const x = (i / (safeVals.length - 1)) * w;
    const y = h - 6 - (v / max) * (h - 14);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPts = `0,${h} ${pts.join(' ')} ${w},${h}`;

  return svgEl(
    'svg',
    { viewBox: `0 0 ${w} ${h}`, class: 'h-full w-full', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svgEl('polygon', { points: areaPts, fill: 'rgba(255,255,255,0.22)' }),
    svgEl('polyline', { points: pts.join(' '), fill: 'none', stroke: '#ffffff', 'stroke-width': '2.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
  );
}

function buildSalesChartSvg(orders) {
  const activeOrders = orders.filter((o) => o.status !== 'Dibatalkan');
  const bucketMap = new Map();
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(d);
    bucketMap.set(key, { label, total: 0, count: 0 });
  }

  for (const o of activeOrders) {
    if (!o.ts) continue;
    const key = new Date(o.ts).toISOString().slice(0, 10);
    if (bucketMap.has(key)) {
      const b = bucketMap.get(key);
      b.total += Number(o.total) || 0;
      b.count += 1;
    }
  }

  const bars = Array.from(bucketMap.values());
  const maxVal = Math.max(...bars.map((b) => b.total), 1);

  return el(
    'div',
    { className: 'grid h-44 grid-cols-7 items-end gap-2 pt-4' },
    bars.map((b) => {
      const pct = b.total > 0 ? Math.max(12, Math.round((b.total / maxVal) * 100)) : 4;
      return el(
        'div',
        { className: 'flex h-full flex-col items-center justify-end gap-1.5', title: `${b.label}: ${formatRupiah(b.total)} (${b.count} pesanan)` },
        el('div', {
          className: `w-full max-w-[38px] rounded-t-xl transition-all duration-300 ${b.total > 0 ? 'bg-gradient-to-t from-[#be123c] to-[#ef233c] shadow-sm' : 'bg-slate-200'}`,
          style: `height:${pct}%`
        }),
        el('span', { className: 'text-[10px] font-bold text-slate-500', textContent: b.label })
      );
    })
  );
}

export function renderAdminDashboard({ products, orders, onQuickEdit }) {
  const revEl = document.getElementById('dash-total-revenue');
  const metaEl = document.getElementById('dash-orders-meta');
  const sparkEl = document.getElementById('dash-hero-sparkline');
  const kpiGrid = document.getElementById('dash-kpi-grid');
  const chartEl = document.getElementById('dash-sales-chart');
  const popList = document.getElementById('dash-popular-products');

  const activeOrders = orders.filter((o) => o.status !== 'Dibatalkan');
  const totalRevenue = activeOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const pendingCount = orders.filter((o) => o.status === 'Menunggu' || o.status === 'Diproses').length;
  const doneCount = orders.filter((o) => o.status === 'Selesai').length;
  const avgOrder = activeOrders.length ? Math.round(totalRevenue / activeOrders.length) : 0;

  if (revEl) revEl.textContent = formatRupiah(totalRevenue);
  if (metaEl) metaEl.textContent = `${orders.length} pesanan dipantau • ${doneCount} selesai`;

  if (sparkEl) {
    const revSeries = activeOrders
      .slice()
      .reverse()
      .slice(-8)
      .map((o) => Number(o.total) || 0);
    sparkEl.replaceChildren(buildSparklineSvg(revSeries));
  }

  if (kpiGrid) {
    kpiGrid.replaceChildren(
      el(
        'div',
        { className: 'min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4' },
        el('p', { className: 'text-[10px] font-bold uppercase text-slate-500 sm:text-[11px]', textContent: 'Pesanan Masuk' }),
        el('p', { className: 'tabular-nums mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl', textContent: String(orders.length) }),
        el('p', { className: 'mt-0.5 text-[10px] font-semibold text-emerald-600 sm:text-[11px]', textContent: 'Real-time RTDB' })
      ),
      el(
        'div',
        { className: 'min-w-0 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 shadow-sm sm:p-4' },
        el('p', { className: 'text-[10px] font-bold uppercase text-amber-800 sm:text-[11px]', textContent: 'Perlu Diproses' }),
        el('p', { className: 'tabular-nums mt-1 text-xl font-extrabold text-amber-900 sm:text-2xl', textContent: String(pendingCount) }),
        el('p', { className: 'mt-0.5 text-[10px] font-semibold text-amber-700 sm:text-[11px]', textContent: 'Menunggu & Diproses' })
      ),
      el(
        'div',
        { className: 'min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4' },
        el('p', { className: 'text-[10px] font-bold uppercase text-slate-500 sm:text-[11px]', textContent: 'Produk Aktif' }),
        el('p', { className: 'tabular-nums mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl', textContent: String(products.length) }),
        el('p', { className: 'mt-0.5 text-[10px] font-semibold text-slate-500 sm:text-[11px]', textContent: 'Lokal & Global' })
      ),
      el(
        'div',
        { className: 'min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4' },
        el('p', { className: 'text-[10px] font-bold uppercase text-slate-500 sm:text-[11px]', textContent: 'Rata-rata Order' }),
        el('p', { className: 'tabular-nums mt-1 break-words text-base font-extrabold text-[#e11d2e] sm:text-xl', textContent: formatRupiah(avgOrder) }),
        el('p', { className: 'mt-0.5 text-[10px] font-semibold text-slate-500 sm:text-[11px]', textContent: 'Per transaksi aktif' })
      )
    );
  }

  if (chartEl) {
    chartEl.replaceChildren(buildSalesChartSvg(orders));
  }

  if (popList) {
    const qtyMap = new Map();
    for (const o of activeOrders) {
      for (const it of normalizeOrderItems(o.items)) {
        const key = it.id || it.n;
        const curr = qtyMap.get(key) || { id: it.id, name: it.n, qty: 0, rev: 0 };
        curr.qty += Number(it.qty) || 0;
        curr.rev += (Number(it.p) || 0) * (Number(it.qty) || 0);
        qtyMap.set(key, curr);
      }
    }

    const ranked = Array.from(qtyMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 4);

    if (!ranked.length) {
      popList.replaceChildren(
        ...products.slice(0, 4).map((p) =>
          el(
            'li',
            { className: 'flex min-w-0 items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-2.5' },
            el('div', { className: 'flex min-w-0 flex-1 items-center gap-2.5' },
              createProductImage(p.img, p.n, 'h-10 w-10 shrink-0 rounded-lg object-cover border border-slate-200', true),
              el('div', { className: 'min-w-0 flex-1' },
                el('p', { className: 'truncate text-xs font-bold text-slate-900', textContent: p.n }),
                el('p', { className: 'tabular-nums text-[11px] font-extrabold text-[#e11d2e]', textContent: formatRupiah(p.p) })
              )
            ),
            el('button', {
              type: 'button',
              className: 'shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-rose-300 hover:text-[#e11d2e]',
              textContent: 'Edit',
              onClick: () => onQuickEdit(p)
            })
          )
        )
      );
      return;
    }

    popList.replaceChildren(
      ...ranked.map((row, idx) =>
        el(
          'li',
          { className: 'flex min-w-0 items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-2.5' },
          el('div', { className: 'flex min-w-0 flex-1 items-center gap-2.5' },
            el('span', {
              className: `flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${idx === 0 ? 'bg-[#e11d2e] text-white' : 'bg-slate-200 text-slate-700'}`,
              textContent: String(idx + 1)
            }),
            el('div', { className: 'min-w-0 flex-1' },
              el('p', { className: 'truncate text-xs font-bold text-slate-900', textContent: row.name }),
              el('p', { className: 'tabular-nums text-[10px] font-semibold text-slate-500', textContent: formatRupiah(row.rev) })
            )
          ),
          el('span', { className: 'shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-extrabold text-[#e11d2e]', textContent: `${row.qty} terjual` })
        )
      )
    );
  }
}

export function renderAdminOrders(orders, actions, { statusFilter = 'all', queryText = '' } = {}) {
  const listEl = document.getElementById('admin-orders-list');
  const countEl = document.getElementById('admin-orders-count');
  const summaryEl = document.getElementById('admin-orders-summary');
  if (!listEl || !countEl) return;

  const onStatusChange = typeof actions === 'function' ? actions : actions?.onStatusChange;
  const onCopyDetail = typeof actions === 'object' ? actions?.onCopyDetail : null;

  countEl.textContent = String(orders.length);

  if (summaryEl) {
    const pendingCount = orders.filter((o) => o.status === 'Menunggu' || o.status === 'Diproses').length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'Dibatalkan')
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    summaryEl.replaceChildren(
      el('div', { className: 'min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-3' },
        el('p', { className: 'text-[10px] font-bold uppercase text-slate-500', textContent: 'Total Pesanan' }),
        el('p', { className: 'tabular-nums mt-0.5 text-lg font-extrabold text-slate-900', textContent: String(orders.length) })
      ),
      el('div', { className: 'min-w-0 rounded-2xl border border-amber-200 bg-amber-50 p-3' },
        el('p', { className: 'text-[10px] font-bold uppercase text-amber-800', textContent: 'Perlu Diproses' }),
        el('p', { className: 'tabular-nums mt-0.5 text-lg font-extrabold text-amber-900', textContent: String(pendingCount) })
      ),
      el('div', { className: 'col-span-2 min-w-0 rounded-2xl border border-rose-200 bg-rose-50 p-3 sm:col-span-1' },
        el('p', { className: 'text-[10px] font-bold uppercase text-[#be123c]', textContent: 'Omzet Dimuat' }),
        el('p', { className: 'tabular-nums mt-0.5 break-words text-lg font-extrabold text-[#9f1239]', textContent: formatRupiah(totalRevenue) })
      )
    );
  }

  const q = String(queryText || '').trim().toLowerCase();
  const visibleOrders = orders.filter((o) => {
    if (statusFilter && statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (q) {
      const hay = `${o.id} ${o.name} ${o.phone} ${o.addr}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!visibleOrders.length) {
    listEl.replaceChildren(
      el('p', {
        className: 'rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500',
        textContent: orders.length ? 'Tidak ada pesanan yang cocok dengan filter.' : 'Belum ada pesanan masuk.'
      })
    );
    return;
  }

  const statuses = ['Menunggu', 'Diproses', 'Dikirim', 'Selesai', 'Dibatalkan'];

  listEl.replaceChildren(
    ...visibleOrders.map((order) => {
      const selectEl = el(
        'select',
        {
          'aria-label': `Ubah status pesanan ${order.id}`,
          className: 'min-h-[36px] rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 focus:border-[#e11d2e] focus:outline-none',
          onChange: (e) => onStatusChange?.(order.id, e.target.value)
        },
        statuses.map((st) => el('option', { value: st, textContent: st, selected: st === order.status }))
      );

      return el(
        'div',
        { className: 'min-w-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs shadow-sm sm:p-4' },
        el(
          'div',
          { className: 'flex flex-wrap items-center justify-between gap-2' },
          el('div', { className: 'min-w-0' },
            el('span', { className: 'block break-all font-mono text-sm font-extrabold text-slate-900 sm:inline', textContent: order.id }),
            el('span', { className: 'text-slate-500 sm:ml-2', textContent: formatDateTime(order.ts) })
          ),
          el('div', { className: 'flex flex-wrap items-center gap-2' },
            el('span', { className: `rounded-full border px-2.5 py-0.5 font-bold ${statusBadgeClass(order.status)}`, textContent: order.status }),
            selectEl
          )
        ),
        el(
          'div',
          { className: 'mt-2.5 space-y-1 break-words border-t border-slate-200/80 pt-2.5 text-slate-700' },
          el('p', { className: 'font-bold text-slate-900', textContent: `${order.name} • ${order.phone}` }),
          el('p', { textContent: `Alamat: ${order.addr}` }),
          el('p', { textContent: `Pembayaran: ${order.pay || '-'}${order.note ? ` • Catatan: ${order.note}` : ''}` })
        ),
        el(
          'ul',
          { className: 'mt-2.5 space-y-1 border-t border-slate-200/80 pt-2.5' },
          normalizeOrderItems(order.items).map((it) =>
            el('li', { className: 'flex min-w-0 justify-between gap-2 text-slate-700' },
              el('span', { className: 'min-w-0 break-words', textContent: `${it.qty}× ${it.n} (${it.o === 'global' ? 'Luar Negeri' : 'Lokal'})` }),
              el('span', { className: 'tabular-nums shrink-0 font-bold text-slate-900', textContent: formatRupiah(it.p * it.qty) })
            )
          )
        ),
        el(
          'div',
          { className: 'mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5' },
          el('div', { className: 'text-sm font-extrabold' },
            el('span', { className: 'mr-2 text-slate-600', textContent: 'Total:' }),
            el('span', { className: 'tabular-nums text-[#e11d2e]', textContent: formatRupiah(order.total) })
          ),
          onCopyDetail
            ? el('button', {
                type: 'button',
                className: 'rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:border-rose-300 hover:text-[#e11d2e]',
                textContent: 'Salin Detail Pesanan',
                onClick: () => onCopyDetail(order)
              })
            : null
        )
      );
    })
  );
}

export function renderAdminProducts(products, actions, { totalCount = products.length } = {}) {
  const listEl = document.getElementById('admin-products-list');
  const countEl = document.getElementById('admin-products-count');
  if (!listEl || !countEl) return;

  const onEdit = typeof actions === 'object' ? actions?.onEdit : null;
  const onDuplicate = typeof actions === 'object' ? actions?.onDuplicate : null;
  const onDelete = typeof actions === 'function' ? actions : actions?.onDelete;

  countEl.textContent = String(totalCount);

  if (!products.length) {
    listEl.replaceChildren(
      el('li', {
        className: 'py-8 text-center text-sm text-slate-500',
        textContent: totalCount ? 'Tidak ada produk yang cocok dengan filter.' : 'Belum ada produk di katalog.'
      })
    );
    return;
  }

  listEl.replaceChildren(
    ...products.map((product) => {
      const meta = originMeta(product.o, product.c);
      return el(
        'li',
        { className: 'flex min-w-0 flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between' },
        el(
          'div',
          { className: 'flex min-w-0 flex-1 items-center gap-3' },
          createProductImage(product.img, product.n, 'h-14 w-14 shrink-0 rounded-xl bg-slate-100 object-cover border border-slate-200', true),
          el('div', { className: 'min-w-0 flex-1' },
            el('p', { className: 'truncate text-sm font-bold text-slate-900', textContent: product.n }),
            el('p', { className: 'tabular-nums mt-0.5 text-xs font-extrabold text-[#e11d2e]', textContent: `${formatRupiah(product.p)} • ${product.cat}` }),
            el('p', { className: 'mt-0.5 truncate text-[11px] text-slate-500', textContent: `${meta.fullLabel} • ID: ${product.id}` })
          )
        ),
        el(
          'div',
          { className: 'flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end' },
          onDuplicate
            ? el('button', {
                type: 'button',
                className: 'min-h-[36px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:flex-none',
                textContent: 'Duplikat',
                onClick: () => onDuplicate(product)
              })
            : null,
          onEdit
            ? el('button', {
                type: 'button',
                className: 'min-h-[36px] flex-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100 sm:flex-none',
                textContent: 'Edit',
                onClick: () => onEdit(product)
              })
            : null,
          onDelete
            ? el('button', {
                type: 'button',
                className: 'min-h-[36px] flex-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 sm:flex-none',
                textContent: 'Hapus',
                onClick: () => onDelete(product)
              })
            : null
        )
      );
    })
  );
}

export function renderAdminSystemStats(items) {
  const container = document.getElementById('admin-system-stats');
  if (!container) return;

  container.replaceChildren(
    ...items.map((item) =>
      el(
        'div',
        { className: 'rounded-2xl border border-slate-200 bg-slate-50 p-4' },
        el('p', { className: 'text-[10px] font-bold uppercase tracking-wider text-slate-500', textContent: item.label }),
        el('p', { className: `mt-1 break-all text-sm font-extrabold ${item.highlight || 'text-slate-900'}`, textContent: item.value })
      )
    )
  );
}
