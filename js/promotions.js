/**
 * js/promotions.js — MotoMoto — Page promotions
 */
import { initFirebase } from './auth.js';
import { initMobileNav } from './nav.js';
import {
  loadProductsFromFirestore, setDB, getPromoProducts,
  calcPromoPercent, fmt, esc, showToast, getCart, saveCart,
} from './store.js';

function renderPromos(products) {
  const grid = document.getElementById('promoGrid');
  const empty = document.getElementById('promoEmpty');
  const count = document.getElementById('promoCount');
  if (!grid) return;

  if (!products.length) {
    grid.innerHTML = '';
    empty?.classList.remove('hidden');
    if (count) count.textContent = '';
    return;
  }
  empty?.classList.add('hidden');
  if (count) count.innerHTML = `<strong>${products.length}</strong> promotion${products.length > 1 ? 's' : ''} active${products.length > 1 ? 's' : ''}`;

  grid.innerHTML = products.map((p) => {
    const pct = calcPromoPercent(p);
    const img = p.image
      ? `<img class="product-img" src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">`
      : `<div class="product-img-placeholder">${p.emoji || '🏷️'}</div>`;
    return `
      <article class="product-card is-promo promo-card">
        <div class="promo-ribbon">−${pct || '?'}%</div>
        <div class="product-img-wrap">${img}</div>
        <div class="product-body">
          <p class="product-brand">${esc(p.brand)}</p>
          <p class="product-name">${esc(p.name)}</p>
          <p class="product-sku">${esc(p.sku || '')}</p>
        </div>
        <div class="product-footer">
          <div class="product-price">
            <span class="price-current">${fmt(p.price)}</span>
            ${p.priceOld ? `<span class="price-old">${fmt(p.priceOld)}</span>` : ''}
          </div>
          <button type="button" class="btn-add-cart" data-id="${esc(p.id)}">+</button>
        </div>
        <p class="promo-savings">Économie : ${p.priceOld ? fmt(p.priceOld - p.price) : '—'}</p>
      </article>`;
  }).join('');

  grid.querySelectorAll('.btn-add-cart').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = products.find((x) => x.id === btn.dataset.id);
      if (!p) return;
      const cart = getCart();
      const ex = cart.find((i) => i.id === p.id);
      if (ex) ex.qty++;
      else cart.push({ id: p.id, name: p.name, brand: p.brand, price: p.price, emoji: p.emoji, image: p.image, qty: 1 });
      saveCart(cart);
      showToast(`${p.name} ajouté au panier.`, 'success');
    });
  });
}

async function init() {
  initMobileNav({});
  const { db } = await initFirebase();
  setDB(db);
  const products = await loadProductsFromFirestore(db);
  renderPromos(getPromoProducts(products));
}

document.addEventListener('DOMContentLoaded', init);
