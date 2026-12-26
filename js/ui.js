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

function originMeta(origin, country) {
  const isGlobal = origin === 'global';
  return {
    isGlobal,
    label: isGlobal ? 'Luar Negeri' : 'Lokal',
    fullLabel: isGlobal ? `Luar Negeri • ${country || 'Impor'}` : `Lokal • ${country || 'Indonesia'}`,
    badgeClass: isGlobal
      ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
      : 'border-emerald-200 bg-emerald-50 text-emerald-800',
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

/* ==========================================================================
   Toast & Screen Reader Announcer
   ========================================================================== */
let toastTimer = null;

export function showToast(message, variant = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const colors =
    variant === 'error'
      ? 'border-rose-200 bg-rose-900 text-white'
      : variant === 'info'
        ? 'border-slate-700 bg-slate-900 text-white'
        : 'border-teal-600 bg-teal-900 text-white';

  const card = el(
    'div',
    {
      role: 'status',
      className: `pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-xl ${colors}`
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
   Native <dialog> Fallback (closedby="any") & ReturnValue Reset
   ========================================================================== */
export function initDialogSystem() {
  const dialogs = document.querySelectorAll('dialog');

  // Reset returnValue setiap dialog ditutup
  for (const dialog of dialogs) {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });
  }

  // Tombol close eksplisit di header/footer dialog
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-dialog]');
    if (!closeBtn) return;
    const dlg = document.getElementById(closeBtn.dataset.closeDialog);
    if (dlg?.open) dlg.close('cancel');
  });

  // Fallback light-dismiss untuk browser tanpa HTMLDialogElement.prototype.closedBy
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

/* ==========================================================================
   Form Validation Sync (:user-invalid + ARIA + fallback)
   ========================================================================== */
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

/**
 * Validasi form saat submit dan arahkan fokus ke field invalid pertama.
 */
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
   Render Katalog & Kategori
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
        ? 'shrink-0 rounded-full bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition'
        : 'shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition',
      onClick: () => onSelect(cat)
    });
  });

  container.replaceChildren(...nodes);
}

export function renderProductGrid(products, { onSelectProduct, onQuickAdd }) {
  const grid = document.getElementById('product-grid');
  const emptyEl = document.getElementById('catalog-empty');
  if (!grid || !emptyEl) return;

  if (!products.length) {
    grid.replaceChildren();
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  const cards = products.map((product) => {
    const meta = originMeta(product.o, product.c);
    const etdText = product.etd || (meta.isGlobal ? '7–14 hari' : '2–4 hari');

    const imgWrap = el(
      'div',
      { className: 'relative aspect-square overflow-hidden bg-slate-100' },
      createProductImage(product.img, product.n, 'h-full w-full object-cover transition duration-300 group-hover:scale-105', true),
      el(
        'span',
        {
          className: `absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shadow-sm backdrop-blur-sm ${meta.badgeClass}`
        },
        el('span', { className: `h-1.5 w-1.5 rounded-full ${meta.dotClass}`, 'aria-hidden': 'true' }),
        meta.fullLabel
      )
    );

    const openDetailBtn = el(
      'button',
      {
        type: 'button',
        className: 'group flex flex-1 flex-col text-left focus-visible:outline-none',
        onClick: () => onSelectProduct(product)
      },
      imgWrap,
      el(
        'div',
        { className: 'flex flex-1 flex-col p-3 sm:p-3.5' },
        el('span', {
          className: 'text-[11px] font-semibold uppercase tracking-wide text-slate-400',
          textContent: product.cat
        }),
        el('h2', {
          className: 'mt-1 line-clamp-2 text-sm font-bold leading-snug text-slate-900 group-hover:text-teal-700',
          textContent: product.n
        }),
        el('p', {
          className: 'mt-auto pt-2 text-base font-extrabold text-teal-700 sm:text-lg',
          textContent: formatRupiah(product.p)
        }),
        el('p', {
          className: 'mt-1 text-[11px] font-medium text-slate-500',
          textContent: `Estimasi tiba: ${etdText}`
        })
      )
    );

    const addBtn = el(
      'button',
      {
        type: 'button',
        className:
          'min-h-[40px] w-full rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-700 active:scale-[0.98]',
        onClick: () => onQuickAdd(product)
      },
      '+ Keranjang'
    );

    return el(
      'li',
      {
        className:
          'product-card flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm'
      },
      openDetailBtn,
      el('div', { className: 'px-3 pb-3 sm:px-3.5 sm:pb-3.5' }, addBtn)
    );
  });

  grid.replaceChildren(...cards);
}

/* ==========================================================================
   Modal Detail Produk (Lazy-loaded `products_detail/{id}`)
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
      el('p', { className: 'text-sm text-slate-500', textContent: 'Mengambil detail & stok produk...' })
    )
  );
}

export function renderProductDetailContent(product, detail, onAddToCart) {
  const titleEl = document.getElementById('dialog-product-title');
  const bodyEl = document.getElementById('dialog-product-body');
  if (!titleEl || !bodyEl) return;

  const meta = originMeta(product.o, product.c);
  const etdText = product.etd || (meta.isGlobal ? '7–14 hari' : '2–4 hari');
  let qty = 1;

  const qtyText = el('span', { className: 'w-8 text-center text-sm font-bold', textContent: '1' });

  const decBtn = el('button', {
    type: 'button',
    'aria-label': 'Kurangi jumlah',
    className: 'h-9 w-9 rounded-lg border border-slate-200 font-bold text-slate-700 hover:bg-slate-100',
    textContent: '−',
    onClick: () => {
      if (qty > 1) {
        qty -= 1;
        qtyText.textContent = String(qty);
      }
    }
  });

  const incBtn = el('button', {
    type: 'button',
    'aria-label': 'Tambah jumlah',
    className: 'h-9 w-9 rounded-lg border border-slate-200 font-bold text-slate-700 hover:bg-slate-100',
    textContent: '+',
    onClick: () => {
      if (qty < 99) {
        qty += 1;
        qtyText.textContent = String(qty);
      }
    }
  });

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
        )
      ),
      el(
        'div',
        { className: 'flex flex-wrap items-center justify-between gap-2' },
        el('p', { className: 'text-2xl font-extrabold text-teal-700', textContent: formatRupiah(product.p) }),
        el('span', {
          className: 'rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700',
          textContent: `Stok: ${detail?.stock ?? '-'} • ${product.cat}`
        })
      ),
      el(
        'div',
        { className: 'rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1' },
        el('p', { textContent: `Asal Pengiriman: ${meta.fullLabel}` }),
        el('p', { textContent: `Estimasi Tiba: ${etdText}` }),
        detail?.spec ? el('p', { className: 'font-medium text-slate-800', textContent: `Spesifikasi: ${detail.spec}` }) : null
      ),
      el(
        'div',
        {},
        el('h2', { className: 'text-xs font-bold uppercase tracking-wide text-slate-500', textContent: 'Deskripsi Produk' }),
        el('p', {
          className: 'mt-1.5 text-sm leading-relaxed text-slate-700',
          textContent: detail?.desc || 'Belum ada deskripsi tersedia.'
        })
      ),
      el(
        'div',
        { className: 'flex items-center justify-between gap-3 border-t border-slate-100 pt-4' },
        el('div', { className: 'flex items-center gap-1.5' }, decBtn, qtyText, incBtn),
        el('button', {
          type: 'button',
          autofocus: true,
          className:
            'min-h-[46px] flex-1 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800',
          textContent: 'Tambah ke Keranjang',
          onClick: () => onAddToCart(product, qty)
        })
      )
    )
  );
}

/* ==========================================================================
   Modal Keranjang & Checkout
   ========================================================================== */
export function renderCartModal(cart, summary, { onUpdateQty, onRemove, onOpenCheckout }) {
  const body = document.getElementById('dialog-cart-body');
  const footer = document.getElementById('dialog-cart-footer');
  if (!body || !footer) return;

  if (!cart.length) {
    body.replaceChildren(
      el(
        'div',
        { className: 'py-10 text-center' },
        el('p', { className: 'text-base font-bold text-slate-800', textContent: 'Keranjang masih kosong' }),
        el('p', {
          className: 'mt-1 text-sm text-slate-500',
          textContent: 'Tambahkan produk Lokal maupun Luar Negeri dari katalog.'
        })
      )
    );
    footer.replaceChildren(
      el('button', {
        type: 'button',
        'data-close-dialog': 'dialog-cart',
        className: 'min-h-[46px] w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white',
        textContent: 'Belanja Sekarang'
      })
    );
    return;
  }

  const list = el(
    'ul',
    { className: 'space-y-3' },
    cart.map((item) => {
      const meta = originMeta(item.o, item.c);
      return el(
        'li',
        { className: 'flex gap-3 rounded-2xl border border-slate-200 p-3' },
        createProductImage(item.img, item.n, 'h-16 w-16 shrink-0 rounded-xl bg-slate-100 object-cover', false),
        el(
          'div',
          { className: 'min-w-0 flex-1' },
          el('span', {
            className: `inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`,
            textContent: meta.fullLabel
          }),
          el('p', { className: 'mt-1 truncate text-sm font-bold text-slate-900', textContent: item.n }),
          el('p', { className: 'text-xs font-extrabold text-teal-700', textContent: formatRupiah(item.p) }),
          el(
            'div',
            { className: 'mt-2 flex items-center justify-between' },
            el(
              'div',
              { className: 'flex items-center gap-1.5' },
              el('button', {
                type: 'button',
                'aria-label': `Kurangi jumlah ${item.n}`,
                className: 'h-8 w-8 rounded-lg border border-slate-200 text-sm font-bold hover:bg-slate-100',
                textContent: '−',
                onClick: () => onUpdateQty(item.id, -1)
              }),
              el('span', { className: 'w-6 text-center text-xs font-bold', textContent: String(item.qty) }),
              el('button', {
                type: 'button',
                'aria-label': `Tambah jumlah ${item.n}`,
                className: 'h-8 w-8 rounded-lg border border-slate-200 text-sm font-bold hover:bg-slate-100',
                textContent: '+',
                onClick: () => onUpdateQty(item.id, 1)
              })
            ),
            el('button', {
              type: 'button',
              className: 'text-xs font-semibold text-rose-600 hover:underline',
              textContent: 'Hapus',
              onClick: () => onRemove(item.id)
            })
          )
        )
      );
    })
  );

  body.replaceChildren(list);

  const originNote =
    summary.hasLokal && summary.hasGlobal
      ? 'Pengiriman gabungan: paket Lokal & Luar Negeri akan diproses terpisah sesuai estimasi asal.'
      : summary.hasGlobal
        ? 'Pengiriman internasional (estimasi 5–15 hari kerja).'
        : 'Pengiriman domestik cepat (estimasi 1–4 hari kerja).';

  footer.replaceChildren(
    el('p', { className: 'mb-2 text-[11px] font-medium text-slate-600', textContent: originNote }),
    el(
      'div',
      { className: 'mb-3 flex items-center justify-between' },
      el('span', { className: 'text-sm font-semibold text-slate-600', textContent: `Total (${summary.totalItems} barang)` }),
      el('span', { className: 'text-lg font-extrabold text-slate-900', textContent: formatRupiah(summary.totalPrice) })
    ),
    el('button', {
      type: 'button',
      className: 'min-h-[48px] w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-800',
      textContent: 'Lanjut ke Checkout',
      onClick: onOpenCheckout
    })
  );
}

export function renderCheckoutSummary(cart, summary) {
  const box = document.getElementById('checkout-summary-box');
  if (!box) return;

  box.replaceChildren(
    el('p', { className: 'font-bold text-slate-900', textContent: `Ringkasan (${summary.totalItems} produk)` }),
    el(
      'ul',
      { className: 'mt-2 space-y-1 text-xs text-slate-600' },
      cart.map((item) =>
        el(
          'li',
          { className: 'flex justify-between gap-2' },
          el('span', { className: 'truncate', textContent: `${item.qty}× ${item.n}` }),
          el('span', { className: 'shrink-0 font-semibold text-slate-800', textContent: formatRupiah(item.p * item.qty) })
        )
      )
    ),
    el(
      'div',
      { className: 'mt-2.5 flex justify-between border-t border-slate-200 pt-2 font-extrabold text-slate-900' },
      el('span', { textContent: 'Total Bayar' }),
      el('span', { className: 'text-teal-700', textContent: formatRupiah(summary.totalPrice) })
    )
  );
}

/* ==========================================================================
   Lacak Pesanan & Panel Admin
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
            ? 'rounded-lg bg-teal-700 px-3 py-1.5 font-mono text-xs font-bold text-white'
            : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-100',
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
      el('p', { className: 'text-sm font-bold text-slate-800', textContent: `Pesanan ${searchedId} tidak ditemukan.` }),
      el('p', {
        className: 'mt-1 text-xs text-slate-500',
        textContent: 'Pastikan ID pesanan benar atau checkout terlebih dahulu.'
      })
    );
    return;
  }

  card.replaceChildren(
    el(
      'div',
      { className: 'flex flex-wrap items-center justify-between gap-2' },
      el(
        'div',
        {},
        el('p', { className: 'font-mono text-sm font-extrabold text-slate-900', textContent: order.id }),
        el('p', { className: 'text-xs text-slate-500', textContent: formatDateTime(order.ts) })
      ),
      el('span', {
        className: `rounded-full border px-3 py-1 text-xs font-bold ${statusBadgeClass(order.status)}`,
        textContent: order.status
      })
    ),
    el(
      'div',
      { className: 'mt-3 space-y-1 border-t border-slate-200 pt-3 text-xs text-slate-700' },
      el('p', { textContent: `Penerima: ${order.name} (${order.phone})` }),
      el('p', { textContent: `Alamat: ${order.addr}` }),
      el('p', { textContent: `Pembayaran: ${order.pay || '-'}` })
    ),
    el(
      'ul',
      { className: 'mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-xs' },
      normalizeOrderItems(order.items).map((it) =>
        el(
          'li',
          { className: 'flex justify-between gap-2' },
          el('span', { textContent: `${it.qty}× ${it.n} (${it.o === 'global' ? 'Luar Negeri' : 'Lokal'})` }),
          el('span', { className: 'font-bold text-slate-900', textContent: formatRupiah(it.p * it.qty) })
        )
      )
    ),
    el(
      'div',
      { className: 'mt-3 flex justify-between border-t border-slate-200 pt-3 text-sm font-extrabold text-slate-900' },
      el('span', { textContent: 'Total Pesanan' }),
      el('span', { className: 'text-teal-700', textContent: formatRupiah(order.total) })
    )
  );
}

export function renderAdminOrders(orders, onStatusChange, statusFilter = 'all') {
  const listEl = document.getElementById('admin-orders-list');
  const countEl = document.getElementById('admin-orders-count');
  const summaryEl = document.getElementById('admin-orders-summary');
  if (!listEl || !countEl) return;

  countEl.textContent = String(orders.length);

  if (summaryEl) {
    const pendingCount = orders.filter((o) => o.status === 'Menunggu' || o.status === 'Diproses').length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'Dibatalkan')
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    summaryEl.replaceChildren(
      el(
        'div',
        { className: 'rounded-xl border border-slate-200 bg-slate-50 p-3' },
        el('p', { className: 'text-[11px] font-bold uppercase text-slate-500', textContent: 'Total Pesanan' }),
        el('p', { className: 'mt-0.5 text-lg font-extrabold text-slate-900', textContent: String(orders.length) })
      ),
      el(
        'div',
        { className: 'rounded-xl border border-amber-200 bg-amber-50 p-3' },
        el('p', { className: 'text-[11px] font-bold uppercase text-amber-800', textContent: 'Perlu Diproses' }),
        el('p', { className: 'mt-0.5 text-lg font-extrabold text-amber-900', textContent: String(pendingCount) })
      ),
      el(
        'div',
        { className: 'col-span-2 rounded-xl border border-teal-200 bg-teal-50 p-3 sm:col-span-1' },
        el('p', { className: 'text-[11px] font-bold uppercase text-teal-800', textContent: 'Omzet Dimuat' }),
        el('p', { className: 'mt-0.5 text-lg font-extrabold text-teal-900', textContent: formatRupiah(totalRevenue) })
      )
    );
  }

  const visibleOrders =
    statusFilter && statusFilter !== 'all'
      ? orders.filter((o) => o.status === statusFilter)
      : orders;

  if (!visibleOrders.length) {
    listEl.replaceChildren(
      el('p', {
        className: 'rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500',
        textContent:
          orders.length && statusFilter !== 'all'
            ? `Tidak ada pesanan dengan status "${statusFilter}".`
            : 'Belum ada pesanan masuk.'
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
          className: 'min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800',
          onChange: (e) => onStatusChange(order.id, e.target.value)
        },
        statuses.map((st) => el('option', { value: st, textContent: st, selected: st === order.status }))
      );

      return el(
        'div',
        { className: 'rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs shadow-sm' },
        el(
          'div',
          { className: 'flex flex-wrap items-center justify-between gap-2' },
          el(
            'div',
            {},
            el('span', { className: 'font-mono text-sm font-extrabold text-slate-900', textContent: order.id }),
            el('span', { className: 'ml-2 text-slate-500', textContent: formatDateTime(order.ts) })
          ),
          el(
            'div',
            { className: 'flex items-center gap-2' },
            el('span', {
              className: `rounded-full border px-2.5 py-0.5 font-bold ${statusBadgeClass(order.status)}`,
              textContent: order.status
            }),
            selectEl
          )
        ),
        el(
          'div',
          { className: 'mt-2.5 space-y-1 border-t border-slate-200/80 pt-2.5 text-slate-700' },
          el('p', { className: 'font-bold text-slate-900', textContent: `${order.name} • ${order.phone}` }),
          el('p', { textContent: `Alamat: ${order.addr}` }),
          el('p', { textContent: `Pembayaran: ${order.pay || '-'}${order.note ? ` • Catatan: ${order.note}` : ''}` })
        ),
        el(
          'ul',
          { className: 'mt-2.5 space-y-1 border-t border-slate-200/80 pt-2.5' },
          normalizeOrderItems(order.items).map((it) =>
            el(
              'li',
              { className: 'flex justify-between gap-2 text-slate-700' },
              el('span', { textContent: `${it.qty}× ${it.n} (${it.o === 'global' ? 'Luar Negeri' : 'Lokal'})` }),
              el('span', { className: 'shrink-0 font-bold text-slate-900', textContent: formatRupiah(it.p * it.qty) })
            )
          )
        ),
        el(
          'div',
          { className: 'mt-2.5 flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold' },
          el('span', { className: 'text-slate-700', textContent: 'Total Pesanan' }),
          el('span', { className: 'text-teal-700', textContent: formatRupiah(order.total) })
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
  const onDelete = typeof actions === 'function' ? actions : actions?.onDelete;

  countEl.textContent = String(totalCount);

  if (!products.length) {
    listEl.replaceChildren(
      el('li', {
        className: 'py-8 text-center text-sm text-slate-500',
        textContent: totalCount ? 'Tidak ada produk yang cocok dengan filter pencarian.' : 'Belum ada produk di katalog.'
      })
    );
    return;
  }

  listEl.replaceChildren(
    ...products.map((product) => {
      const meta = originMeta(product.o, product.c);
      return el(
        'li',
        { className: 'flex flex-wrap items-center justify-between gap-3 py-3' },
        el(
          'div',
          { className: 'flex min-w-0 flex-1 items-center gap-3' },
          createProductImage(product.img, product.n, 'h-14 w-14 shrink-0 rounded-xl bg-slate-100 object-cover border border-slate-200', true),
          el(
            'div',
            { className: 'min-w-0' },
            el('p', { className: 'truncate text-sm font-bold text-slate-900', textContent: product.n }),
            el('p', {
              className: 'mt-0.5 text-xs font-semibold text-teal-700',
              textContent: `${formatRupiah(product.p)} • ${product.cat}`
            }),
            el('p', {
              className: 'mt-0.5 truncate text-[11px] text-slate-500',
              textContent: `${meta.fullLabel} • ID: ${product.id}`
            })
          )
        ),
        el(
          'div',
          { className: 'flex shrink-0 items-center gap-2' },
          onEdit
            ? el('button', {
                type: 'button',
                className: 'min-h-[40px] rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 transition',
                textContent: 'Edit',
                onClick: () => onEdit(product)
              })
            : null,
          onDelete
            ? el('button', {
                type: 'button',
                className: 'min-h-[40px] rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition',
                textContent: 'Hapus',
                onClick: () => onDelete(product)
              })
            : null
        )
      );
    })
  );
}

/* ==========================================================================
   Akun Pengguna (Header Badge, Profil, & Riwayat Pesanan Akun)
   ========================================================================== */
export function renderHeaderAccountState(user) {
  const avatarBox = document.getElementById('header-account-avatar');
  const label = document.getElementById('header-account-label');
  if (!avatarBox || !label) return;

  if (!user) {
    label.textContent = 'Masuk';
    avatarBox.className =
      'inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-100 text-xs font-extrabold text-teal-800';
    avatarBox.textContent = '👤';
    return;
  }

  label.textContent = user.displayName || 'Akun';
  if (user.photoURL) {
    avatarBox.className = 'inline-flex h-6 w-6 overflow-hidden rounded-full bg-slate-200';
    avatarBox.replaceChildren(
      el('img', {
        src: safeImageUrl(user.photoURL),
        alt: '',
        className: 'h-full w-full object-cover',
        width: 24,
        height: 24
      })
    );
  } else {
    const initial = (user.displayName || user.email || 'B').charAt(0).toUpperCase();
    avatarBox.className =
      'inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 text-xs font-extrabold text-white';
    avatarBox.textContent = initial;
  }
}

export function renderAccountView(user, profile) {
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
  const verifyBadge = document.getElementById('account-verify-badge');
  const resendBtn = document.getElementById('account-resend-verify-btn');

  if (nameEl) nameEl.textContent = user.displayName || 'Pengguna Baypall';
  if (emailEl) emailEl.textContent = user.email || '-';
  if (uidEl) uidEl.textContent = user.uid || '-';

  if (avatarBox) {
    if (user.photoURL) {
      avatarBox.replaceChildren(
        el('img', {
          src: safeImageUrl(user.photoURL),
          alt: user.displayName || 'Foto profil',
          className: 'h-full w-full object-cover',
          width: 56,
          height: 56
        })
      );
    } else {
      avatarBox.textContent = (user.displayName || user.email || 'B').charAt(0).toUpperCase();
    }
  }

  if (verifyBadge && resendBtn) {
    if (user.emailVerified) {
      verifyBadge.className =
        'inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800';
      verifyBadge.textContent = 'Email Terverifikasi';
      resendBtn.hidden = true;
    } else {
      verifyBadge.className =
        'inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900';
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
      el('p', {
        className: 'rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500',
        textContent: 'Belum ada riwayat pesanan yang terhubung ke akun ini.'
      })
    );
    return;
  }

  container.replaceChildren(
    ...orders.map((order) =>
      el(
        'div',
        { className: 'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs' },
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
          el('span', {
            className: `rounded-full border px-2.5 py-0.5 font-bold ${statusBadgeClass(order.status)}`,
            textContent: order.status
          }),
          el('button', {
            type: 'button',
            className: 'rounded-lg bg-teal-700 px-3 py-1.5 font-bold text-white hover:bg-teal-800',
            textContent: 'Lacak',
            onClick: () => onTrackOrder(order.id)
          })
        )
      )
    )
  );
}

/**
 * Menampilkan/menyembunyikan tombol navigasi Admin di header desktop & bottom nav seluler.
 */
export function setAdminNavVisibility(isAdmin) {
  const desktopBtn = document.getElementById('nav-admin-desktop');
  const mobileItem = document.getElementById('nav-admin-mobile-item');
  const mobileList = document.getElementById('mobile-nav-list');

  if (desktopBtn) desktopBtn.hidden = !isAdmin;
  if (mobileItem) mobileItem.hidden = !isAdmin;
  if (mobileList) {
    mobileList.classList.toggle('grid-cols-5', Boolean(isAdmin));
    mobileList.classList.toggle('grid-cols-4', !isAdmin);
  }
}
