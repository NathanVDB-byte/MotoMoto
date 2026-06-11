/**
 * js/script.js — MotoMoto — Boutique (index.html)
 */
import { initFirebase, getRoleLabel } from './auth.js';
import { initMobileNav, initFiltersDrawer } from './nav.js';
import {
  loadCategoriesFromFirestore, loadProductsFromFirestore,
  getCategories, getProducts, setDB, setProducts,
  getFavorites, isFavorite, toggleFavorite, updateFavoritesBadge,
  getCart, saveCart, fmt, esc, showToast, calcPromoPercent,
} from './store.js';

const state = {
  filtered: [],
  cart: getCart(),
  activeCategory: 'tous',
  filters: { brands: [], priceMin: '', priceMax: '', inStock: false, sort: 'default' },
  searchQuery: '',
  currentUser: null,
};

let filtersDrawer = null;

function syncFiltersFromDOM() {
  const brandsEl = document.getElementById('brandsFilter');
  state.filters.brands = brandsEl
    ? [...brandsEl.querySelectorAll('.brand-cb:checked')].map((c) => c.value)
    : [];
  state.filters.priceMin = document.getElementById('priceMin')?.value ?? '';
  state.filters.priceMax = document.getElementById('priceMax')?.value ?? '';
  state.filters.inStock = document.getElementById('inStockFilter')?.checked ?? false;
  state.filters.sort = document.getElementById('sortSelect')?.value ?? 'default';
  state.searchQuery = document.getElementById('searchInput')?.value?.trim() ?? '';
}

function applyFilters() {
  syncFiltersFromDOM();
  let list = [...getProducts()];

  if (state.activeCategory !== 'tous') list = list.filter((p) => p.category === state.activeCategory);
  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    list = list.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q)
    );
  }
  if (state.filters.brands.length) list = list.filter((p) => state.filters.brands.includes(p.brand));
  if (state.filters.priceMin !== '') list = list.filter((p) => p.price >= parseFloat(state.filters.priceMin));
  if (state.filters.priceMax !== '') list = list.filter((p) => p.price <= parseFloat(state.filters.priceMax));
  if (state.filters.inStock) list = list.filter((p) => p.stock > 0);

  switch (state.filters.sort) {
    case 'price-asc': list.sort((a, b) => a.price - b.price); break;
    case 'price-desc': list.sort((a, b) => b.price - a.price); break;
    case 'name-asc': list.sort((a, b) => a.name.localeCompare(b.name, 'fr')); break;
    case 'featured': list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0)); break;
    default: break;
  }

  state.filtered = list;
  renderProducts();
  updateProductsCount();
}

function buildBrandFilters() {
  const brands = [...new Set(getProducts().map((p) => p.brand))].sort();
  const el = document.getElementById('brandsFilter');
  if (!el) return;
  const selected = new Set(state.filters.brands);
  el.innerHTML = brands.map((b) => `
    <label class="filter-option">
      <input type="checkbox" class="brand-cb" value="${esc(b)}" ${selected.has(b) ? 'checked' : ''}> ${esc(b)}
    </label>
  `).join('');
  el.querySelectorAll('.brand-cb').forEach((cb) => {
    cb.addEventListener('change', () => {
      state.filters.brands = [...el.querySelectorAll('.brand-cb:checked')].map((c) => c.value);
    });
  });
}

function renderSkeletons(n = 8) {
  const grid = document.getElementById('productsGrid');
  if (!grid) return;
  grid.innerHTML = Array.from({ length: n }, () => `
    <div class="product-card-skeleton" aria-hidden="true">
      <div class="skeleton skel-img"></div>
      <div class="skel-body">
        <div class="skeleton skel-line" style="width:40%"></div>
        <div class="skeleton skel-title"></div>
        <div class="skeleton skel-line" style="width:60%"></div>
        <div class="skeleton skel-price"></div>
      </div>
    </div>
  `).join('');
}

function renderProducts() {
  const grid = document.getElementById('productsGrid');
  if (!grid) return;

  if (!state.filtered.length) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🔍</div>
        <h3>Aucun produit trouvé</h3>
        <p>Essayez d'élargir vos critères ou réinitialisez les filtres.</p>
        <button class="btn btn-secondary" id="emptyReset">Réinitialiser</button>
      </div>`;
    document.getElementById('emptyReset')?.addEventListener('click', resetFilters);
    return;
  }

  grid.innerHTML = state.filtered.map((p) => {
    const outOfStock = p.stock === 0;
    const fav = isFavorite(p.id);
    const imgHtml = p.image
      ? `<img class="product-img" src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">`
      : `<div class="product-img-placeholder">${p.emoji || '🏍️'}</div>`;
    const pct = calcPromoPercent(p);
    const badges = [
      p.isNew ? '<span class="badge badge-new">Nouveau</span>' : '',
      p.isPromo || pct ? `<span class="badge badge-promo">${pct ? `−${pct}%` : 'Promo'}</span>` : '',
      outOfStock ? '<span class="badge badge-rupture">Rupture</span>' : '<span class="badge badge-stock">En stock</span>',
    ].filter(Boolean).join('');
    const oldPrice = p.priceOld ? `<span class="price-old">${fmt(p.priceOld)}</span>` : '';

    return `
      <article class="product-card${p.isPromo ? ' is-promo' : ''}" data-id="${esc(p.id)}" tabindex="0">
        <div class="product-img-wrap">
          ${imgHtml}
          <div class="product-badges">${badges}</div>
          <button type="button" class="product-wishlist${fav ? ' active' : ''}" data-fav="${esc(p.id)}" aria-label="${fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${fav ? '♥' : '♡'}</button>
        </div>
        <div class="product-body">
          <p class="product-brand">${esc(p.brand)}</p>
          <p class="product-name">${esc(p.name)}</p>
          <p class="product-sku">${esc(p.sku || '')}</p>
        </div>
        <div class="product-footer">
          <div class="product-price"><span class="price-current">${fmt(p.price)}</span>${oldPrice}</div>
          <button type="button" class="btn-add-cart" data-id="${esc(p.id)}" ${outOfStock ? 'disabled' : ''}>${outOfStock ? '✕' : '+'}</button>
        </div>
      </article>`;
  }).join('');

  grid.querySelectorAll('.product-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.btn-add-cart, .product-wishlist')) return;
      openProductModal(card.dataset.id);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProductModal(card.dataset.id); }
    });
  });
  grid.querySelectorAll('.btn-add-cart').forEach((btn) => {
    btn.addEventListener('click', (e) => { e.stopPropagation(); addToCart(btn.dataset.id); });
  });
  grid.querySelectorAll('.product-wishlist').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const added = toggleFavorite(btn.dataset.fav);
      btn.classList.toggle('active', added);
      btn.textContent = added ? '♥' : '♡';
      btn.setAttribute('aria-label', added ? 'Retirer des favoris' : 'Ajouter aux favoris');
      updateFavoritesBadge();
      renderFavoritesDrawer();
      showToast(added ? 'Ajouté aux favoris.' : 'Retiré des favoris.', added ? 'success' : 'info');
    });
  });
}

function updateProductsCount() {
  const el = document.getElementById('productsCount');
  if (el) el.innerHTML = `<strong>${state.filtered.length}</strong> produit${state.filtered.length !== 1 ? 's' : ''}`;
}

function renderCategories() {
  const grid = document.getElementById('categoriesGrid');
  if (!grid) return;
  grid.innerHTML = getCategories().map((c) => `
    <button type="button" class="category-card${state.activeCategory === c.id ? ' active' : ''}"
            data-cat="${c.id}" aria-pressed="${state.activeCategory === c.id}">
      <span class="category-icon">${c.emoji || '📦'}</span>
      <span class="category-name">${esc(c.label)}</span>
    </button>
  `).join('');
  grid.querySelectorAll('.category-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.cat;
      renderCategories();
      applyFilters();
      document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function openProductModal(id) {
  const p = getProducts().find((x) => x.id === id);
  if (!p) return;
  const overlay = document.getElementById('productModal');
  const body = document.getElementById('modalBody');
  const title = document.getElementById('modalProductName');
  if (!overlay || !body) return;

  title.textContent = p.name;
  const fav = isFavorite(p.id);
  const imgHtml = p.image
    ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" style="width:100%;height:100%;object-fit:cover;border-radius:var(--r-lg)">`
    : `<span style="font-size:5rem">${p.emoji || '🏍️'}</span>`;
  const compat = p.bikeCompatibility?.length
    ? `<p class="modal-compat-title">Compatibilité</p><ul class="modal-compat">${p.bikeCompatibility.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : '';
  const pct = calcPromoPercent(p);

  body.innerHTML = `
    <div class="modal-img-wrap">${imgHtml}</div>
    <div>
      <p class="modal-product-brand">${esc(p.brand)}</p>
      <h3 class="modal-product-name">${esc(p.name)}</h3>
      <p class="modal-sku">Réf. ${esc(p.sku || '—')}</p>
      <div class="modal-price">
        <span class="price-main">${fmt(p.price)}</span>
        ${p.priceOld ? `<span class="price-old">${fmt(p.priceOld)}</span>` : ''}
        ${pct ? `<span class="badge badge-promo">−${pct}%</span>` : ''}
      </div>
      <p class="modal-desc">${esc(p.description || '')}</p>
      ${compat}
      <div class="modal-actions">
        <button type="button" class="btn btn-primary btn-lg modal-add-cart" ${p.stock === 0 ? 'disabled' : ''}>🛒 Ajouter au panier</button>
        <button type="button" class="btn btn-secondary modal-fav" data-fav="${esc(p.id)}">${fav ? '♥ Favori' : '♡ Favoris'}</button>
        <button type="button" class="btn btn-ghost" data-close-modal>Fermer</button>
      </div>
    </div>`;

  body.querySelector('.modal-add-cart')?.addEventListener('click', () => { addToCart(p.id); closeProductModal(); });
  body.querySelector('.modal-fav')?.addEventListener('click', (e) => {
    const added = toggleFavorite(e.currentTarget.dataset.fav);
    e.currentTarget.textContent = added ? '♥ Favori' : '♡ Favoris';
    updateFavoritesBadge();
    renderFavoritesDrawer();
    applyFilters();
    showToast(added ? 'Ajouté aux favoris.' : 'Retiré des favoris.', 'success');
  });
  body.querySelector('[data-close-modal]')?.addEventListener('click', closeProductModal);
  overlay.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeProductModal() {
  document.getElementById('productModal')?.classList.remove('open');
  document.body.style.overflow = '';
}

function addToCart(id) {
  const p = getProducts().find((x) => x.id === id);
  if (!p || p.stock === 0) { showToast('Produit indisponible.', 'error'); return; }
  const existing = state.cart.find((i) => i.id === id);
  if (existing) {
    if (existing.qty >= p.stock) { showToast('Stock maximum atteint.', 'info'); return; }
    existing.qty++;
  } else {
    state.cart.push({ id: p.id, name: p.name, brand: p.brand, price: p.price, emoji: p.emoji, image: p.image, qty: 1 });
  }
  saveCart(state.cart);
  updateCartBadge();
  renderCartItems();
  showToast(`${p.name} ajouté au panier.`, 'success');
}

function removeFromCart(id) {
  state.cart = state.cart.filter((i) => i.id !== id);
  saveCart(state.cart);
  updateCartBadge();
  renderCartItems();
}

function updateQty(id, delta) {
  const item = state.cart.find((i) => i.id === id);
  if (!item) return;
  item.qty = Math.max(1, item.qty + delta);
  const product = getProducts().find((p) => p.id === id);
  if (product && item.qty > product.stock) item.qty = product.stock;
  saveCart(state.cart);
  updateCartBadge();
  renderCartItems();
}

function updateCartBadge() {
  const total = state.cart.reduce((s, i) => s + i.qty, 0);
  const badge = document.getElementById('cartCount');
  if (badge) { badge.textContent = total; badge.classList.toggle('visible', total > 0); }
}

function renderCartItems() {
  const container = document.getElementById('cartItems');
  const totalEl = document.getElementById('cartTotal');
  if (!container) return;
  if (!state.cart.length) {
    container.innerHTML = `<div class="cart-empty-state"><div class="cart-empty-icon">🛒</div><p>Votre panier est vide.</p></div>`;
    if (totalEl) totalEl.textContent = '0,00 €';
    return;
  }
  container.innerHTML = state.cart.map((item) => `
    <div class="cart-item">
      <div class="cart-item-img">${item.image ? `<img src="${esc(item.image)}" alt="">` : `<span>${item.emoji || '📦'}</span>`}</div>
      <div class="cart-item-info">
        <p class="cart-item-name">${esc(item.name)}</p>
        <p class="cart-item-brand">${esc(item.brand)}</p>
        <div class="cart-item-qty">
          <button type="button" class="qty-btn" data-action="dec" data-id="${esc(item.id)}">−</button>
          <span class="qty-val">${item.qty}</span>
          <button type="button" class="qty-btn" data-action="inc" data-id="${esc(item.id)}">+</button>
        </div>
      </div>
      <div class="cart-item-right">
        <span class="cart-item-price">${fmt(item.price * item.qty)}</span>
        <button type="button" class="cart-item-del" data-id="${esc(item.id)}">✕</button>
      </div>
    </div>`).join('');
  if (totalEl) totalEl.textContent = fmt(state.cart.reduce((s, i) => s + i.price * i.qty, 0));
  container.querySelectorAll('.qty-btn').forEach((btn) => {
    btn.addEventListener('click', () => updateQty(btn.dataset.id, btn.dataset.action === 'inc' ? 1 : -1));
  });
  container.querySelectorAll('.cart-item-del').forEach((btn) => {
    btn.addEventListener('click', () => removeFromCart(btn.dataset.id));
  });
}

function renderFavoritesDrawer() {
  const container = document.getElementById('favItems');
  if (!container) return;
  const favIds = getFavorites();
  const items = getProducts().filter((p) => favIds.includes(p.id));
  if (!items.length) {
    container.innerHTML = `<div class="cart-empty-state"><div class="cart-empty-icon">♡</div><p>Aucun favori pour le moment.</p></div>`;
    return;
  }
  container.innerHTML = items.map((p) => `
    <div class="cart-item">
      <div class="cart-item-img"><span>${p.emoji || '🔧'}</span></div>
      <div class="cart-item-info">
        <p class="cart-item-name">${esc(p.name)}</p>
        <p class="cart-item-brand">${fmt(p.price)}</p>
      </div>
      <div class="cart-item-right">
        <button type="button" class="btn btn-sm btn-secondary fav-add-cart" data-id="${esc(p.id)}">+ Panier</button>
        <button type="button" class="cart-item-del fav-remove" data-id="${esc(p.id)}">✕</button>
      </div>
    </div>`).join('');
  container.querySelectorAll('.fav-add-cart').forEach((btn) => {
    btn.addEventListener('click', () => { addToCart(btn.dataset.id); });
  });
  container.querySelectorAll('.fav-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleFavorite(btn.dataset.id);
      updateFavoritesBadge();
      renderFavoritesDrawer();
      applyFilters();
    });
  });
}

function openFavorites() { document.getElementById('favDrawer')?.classList.add('open'); document.getElementById('favOverlay')?.classList.add('open'); renderFavoritesDrawer(); }
function closeFavorites() { document.getElementById('favDrawer')?.classList.remove('open'); document.getElementById('favOverlay')?.classList.remove('open'); }
function openCart() { document.getElementById('cartDrawer')?.classList.add('open'); document.getElementById('cartOverlay')?.classList.add('open'); renderCartItems(); }
function closeCart() { document.getElementById('cartDrawer')?.classList.remove('open'); document.getElementById('cartOverlay')?.classList.remove('open'); }

function resetFilters() {
  state.filters = { brands: [], priceMin: '', priceMax: '', inStock: false, sort: 'default' };
  state.searchQuery = '';
  state.activeCategory = 'tous';
  ['searchInput', 'priceMin', 'priceMax'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
  const inStock = document.getElementById('inStockFilter');
  const sortSelect = document.getElementById('sortSelect');
  if (inStock) inStock.checked = false;
  if (sortSelect) sortSelect.value = 'default';
  buildBrandFilters();
  renderCategories();
  applyFilters();
  filtersDrawer?.close();
}

function updateAuthUI(user, role) {
  state.currentUser = user;
  const authBtn = document.getElementById('authBtn');
  const mobileAuth = document.getElementById('mobileAuthBtn');
  if (user && authBtn) {
    const initial = (user.displayName || user.email || '?')[0].toUpperCase();
    authBtn.innerHTML = `<span class="auth-avatar">${initial}</span><span class="auth-btn-label">Compte</span><span class="role-badge role-badge--${role || 'acheteur'}">${esc(getRoleLabel(role))}</span>`;
    authBtn.classList.add('logged');
    if (mobileAuth) mobileAuth.innerHTML = `<i class="fa-solid fa-user" aria-hidden="true"></i> Mon compte (${esc(getRoleLabel(role))})`;
  } else if (authBtn) {
    authBtn.innerHTML = '<i class="fa-solid fa-user" aria-hidden="true"></i><span class="auth-btn-label">Connexion</span>';
    authBtn.classList.remove('logged');
    if (mobileAuth) mobileAuth.innerHTML = '<i class="fa-solid fa-user" aria-hidden="true"></i> Connexion';
  }
}

function bindAuth() {
  document.querySelectorAll('.auth-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach((t) => { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      const isLogin = tab.dataset.tab === 'login';
      document.getElementById('loginForm').style.display = isLogin ? '' : 'none';
      document.getElementById('registerForm').style.display = isLogin ? 'none' : '';
    });
  });

  const openAuth = () => { document.getElementById('authModal')?.classList.add('open'); document.body.style.overflow = 'hidden'; };
  const closeAuth = () => { document.getElementById('authModal')?.classList.remove('open'); document.body.style.overflow = ''; };

  document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    errEl.textContent = '';
    try {
      await window._mmAuth.signIn(document.getElementById('loginEmail').value.trim(), document.getElementById('loginPassword').value);
      closeAuth();
      showToast('Connecté.', 'success');
    } catch (err) { errEl.textContent = 'Identifiants incorrects.'; }
  });

  document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('registerError');
    const pw = document.getElementById('regPassword').value;
    const pw2 = document.getElementById('regPassword2').value;
    if (pw !== pw2) { errEl.textContent = 'Mots de passe différents.'; return; }
    try {
      await window._mmAuth.signUp(document.getElementById('regEmail').value.trim(), pw);
      closeAuth();
      showToast('Compte créé !', 'success');
    } catch (err) { errEl.textContent = 'Erreur lors de l\'inscription.'; }
  });

  document.getElementById('authBtn')?.addEventListener('click', async () => {
    if (state.currentUser) { await window._mmAuth.signOut(); showToast('Déconnecté.', 'info'); }
    else openAuth();
  });
  document.getElementById('authModalClose')?.addEventListener('click', closeAuth);
  document.getElementById('forgotPasswordLink')?.addEventListener('click', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    if (email) { await window._mmAuth.resetPassword(email); showToast('Email envoyé.', 'info'); }
  });
}

async function init() {
  const { db } = await initFirebase();
  setDB(db);
  if (window._mmAuth) window._mmAuth.onAuthChange(updateAuthUI);

  initMobileNav({
    onAuthClick: () => {
      if (state.currentUser && window._mmAuth) window._mmAuth.signOut();
      else document.getElementById('authModal')?.classList.add('open');
    },
  });
  filtersDrawer = initFiltersDrawer();

  renderSkeletons();
  await loadCategoriesFromFirestore(db);
  await loadProductsFromFirestore(db);
  renderCategories();
  buildBrandFilters();
  applyFilters();
  renderCartItems();
  updateCartBadge();
  updateFavoritesBadge();

  let searchTimer;
  document.getElementById('searchInput')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.searchQuery = e.target.value; applyFilters(); }, 280);
  });
  document.getElementById('sortSelect')?.addEventListener('change', applyFilters);
  document.getElementById('applyFilters')?.addEventListener('click', () => { applyFilters(); filtersDrawer?.close(); });
  document.getElementById('resetFilters')?.addEventListener('click', resetFilters);
  document.getElementById('cartToggle')?.addEventListener('click', openCart);
  document.getElementById('cartClose')?.addEventListener('click', closeCart);
  document.getElementById('cartOverlay')?.addEventListener('click', closeCart);
  document.getElementById('favToggle')?.addEventListener('click', openFavorites);
  document.getElementById('favClose')?.addEventListener('click', closeFavorites);
  document.getElementById('favOverlay')?.addEventListener('click', closeFavorites);
  document.getElementById('checkoutBtn')?.addEventListener('click', () => {
    if (!state.cart.length) { showToast('Panier vide.', 'info'); return; }
    closeCart();
    window.location.href = 'checkout.html';
  });
  document.getElementById('newsletterForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    showToast('Inscription confirmée !', 'success');
    e.target.reset();
  });
  document.getElementById('modalClose')?.addEventListener('click', closeProductModal);
  document.getElementById('productModal')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeProductModal(); });
  document.getElementById('authModal')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.classList.remove('open'); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeProductModal(); closeCart(); closeFavorites(); filtersDrawer?.close(); }
  });

  bindAuth();
}

document.addEventListener('DOMContentLoaded', init);
