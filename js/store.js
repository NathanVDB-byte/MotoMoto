/**
 * js/store.js — MotoMoto
 * Couche données partagée : catégories, produits, panier, favoris
 */
import { FIREBASE_ENABLED } from './firebase-config.js';

export const SHIPPING = {
  STANDARD: 6.9,
  EXPRESS: 12.9,
  FREE_THRESHOLD: 99,
};

export const ORDER_STATUSES = [
  'en_attente',
  'confirmee',
  'preparation',
  'expediee',
  'annulee',
];

export const ORDER_STATUS_LABELS = {
  en_attente: 'En attente',
  confirmee: 'Confirmée',
  preparation: 'En préparation',
  expediee: 'Expédiée',
  annulee: 'Annulée',
};

export const DEFAULT_CATEGORIES = [
  { id: 'tous', label: 'Tous', emoji: '🏍️', order: 0, active: true, system: true },
  { id: 'freinage', label: 'Freinage', emoji: '🛑', order: 1, active: true },
  { id: 'transmission', label: 'Transmission', emoji: '⛓️', order: 2, active: true },
  { id: 'entretien', label: 'Entretien', emoji: '🔧', order: 3, active: true },
  { id: 'carrosserie', label: 'Carrosserie', emoji: '🏗️', order: 4, active: true },
  { id: 'accessoires', label: 'Accessoires', emoji: '💡', order: 5, active: true },
  { id: 'equipement', label: 'Équipement', emoji: '🪖', order: 6, active: true },
];

export const DEMO_PRODUCTS = [
  { id: 'demo-01', name: 'Plaquettes de frein Performance EBC HH', category: 'freinage', brand: 'EBC Brakes', price: 42.90, priceOld: null, stock: 15, description: 'Plaquettes frittées haute performance.', image: null, emoji: '🛑', sku: 'EBC-FA213HH', featured: true, isNew: false, isPromo: false, promoPercent: null, bikeCompatibility: ['Yamaha YZF-R1'] },
  { id: 'demo-02', name: 'Kit Chaîne DID 520 VX3 Gold', category: 'transmission', brand: 'DID', price: 89.00, priceOld: 109.00, stock: 8, description: 'Kit chaîne O-ring X-Ring 520.', image: null, emoji: '⛓️', sku: 'DID-520VX3', featured: true, isNew: false, isPromo: true, promoPercent: 18, bikeCompatibility: ['Kawasaki Z900'] },
  { id: 'demo-03', name: 'Filtre à Huile HifloFiltro HF204', category: 'entretien', brand: 'HifloFiltro', price: 8.90, priceOld: null, stock: 45, description: 'Filtre à huile premium OEM.', image: null, emoji: '🔧', sku: 'HF204', featured: false, isNew: false, isPromo: false, promoPercent: null, bikeCompatibility: ['Honda CB500'] },
  { id: 'demo-04', name: 'Leviers Réglables CNC Vortex', category: 'freinage', brand: 'Vortex', price: 74.00, priceOld: null, stock: 6, description: 'Paire leviers CNC aluminium.', image: null, emoji: '🎮', sku: 'VX-L202S', featured: true, isNew: true, isPromo: false, promoPercent: null, bikeCompatibility: ['Yamaha MT-09'] },
  { id: 'demo-05', name: 'Clignotants LED Rizoma Freccia', category: 'accessoires', brand: 'Rizoma', price: 119.00, priceOld: 139.00, stock: 12, description: 'Clignotants LED séquentiels.', image: null, emoji: '💡', sku: 'RIZ-FRE103B', featured: false, isNew: false, isPromo: true, promoPercent: 14, bikeCompatibility: ['Universel'] },
  { id: 'demo-06', name: 'Casque Shark Race-R Pro GP', category: 'equipement', brand: 'Shark', price: 649.00, priceOld: null, stock: 3, description: 'Casque ECE 22.06.', image: null, emoji: '🪖', sku: 'SHA-RRGP', featured: true, isNew: false, isPromo: false, promoPercent: null, bikeCompatibility: ['Taille L'] },
  { id: 'demo-07', name: 'Huile Motul 7100 10W40 — 4L', category: 'entretien', brand: 'Motul', price: 38.50, priceOld: null, stock: 25, description: 'Huile 100% synthétique.', image: null, emoji: '🛢️', sku: 'MOT-7100', featured: false, isNew: false, isPromo: false, promoPercent: null, bikeCompatibility: ['4 temps'] },
  { id: 'demo-08', name: 'Batterie Yuasa YTZ10S AGM', category: 'entretien', brand: 'Yuasa', price: 79.90, priceOld: 94.00, stock: 9, description: 'Batterie AGM sans entretien.', image: null, emoji: '🔋', sku: 'YUA-YTZ10S', featured: false, isNew: false, isPromo: true, promoPercent: 15, bikeCompatibility: ['Honda CBR'] },
];

const store = {
  categories: [...DEFAULT_CATEGORIES],
  products: [],
  db: null,
};

export function getCategories(includeAll = true) {
  const list = store.categories.filter((c) => c.active !== false && (includeAll || c.id !== 'tous'));
  return list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function getProductCategories() {
  return getCategories(false);
}

export function setDB(db) { store.db = db; }
export function getDB() { return store.db; }
export function getProducts() { return store.products; }
export function setProducts(products) { store.products = products; }

export function calcPromoPercent(product) {
  if (product.promoPercent) return Math.round(product.promoPercent);
  if (product.priceOld && product.priceOld > product.price) {
    return Math.round((1 - product.price / product.priceOld) * 100);
  }
  return null;
}

export function isPromoProduct(p) {
  return !!(p.isPromo || (p.priceOld && p.priceOld > p.price));
}

export function getPromoProducts(products = store.products) {
  return products.filter(isPromoProduct);
}

// ─── Favoris (localStorage) ──────────────────────────────────────────────────

export function getFavorites() {
  try { return JSON.parse(localStorage.getItem('mm_favorites') || '[]'); }
  catch { return []; }
}

export function isFavorite(id) {
  return getFavorites().includes(id);
}

export function toggleFavorite(id) {
  const favs = getFavorites();
  const idx = favs.indexOf(id);
  if (idx >= 0) favs.splice(idx, 1);
  else favs.push(id);
  localStorage.setItem('mm_favorites', JSON.stringify(favs));
  return favs.includes(id);
}

export function updateFavoritesBadge() {
  const n = getFavorites().length;
  document.querySelectorAll('[data-fav-count]').forEach((el) => {
    el.textContent = n;
    el.classList.toggle('visible', n > 0);
  });
}

// ─── Panier (sessionStorage) ─────────────────────────────────────────────────

export function getCart() {
  try { return JSON.parse(sessionStorage.getItem('mm_cart') || '[]'); }
  catch { return []; }
}

export function saveCart(cart) {
  sessionStorage.setItem('mm_cart', JSON.stringify(cart));
}

export function clearCart() {
  sessionStorage.removeItem('mm_cart');
}

export function cartSubtotal(cart = getCart()) {
  return cart.reduce((s, i) => s + i.price * i.qty, 0);
}

export function calcShipping(subtotal, mode = 'standard') {
  if (subtotal >= SHIPPING.FREE_THRESHOLD) return 0;
  return mode === 'express' ? SHIPPING.EXPRESS : SHIPPING.STANDARD;
}

// ─── Firestore loaders ─────────────────────────────────────────────────────

export async function loadCategoriesFromFirestore(db) {
  if (!db || !FIREBASE_ENABLED) {
    store.categories = [...DEFAULT_CATEGORIES];
    return store.categories;
  }
  try {
    const { collection, getDocs, query, orderBy } =
      await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
    const snap = await getDocs(query(collection(db, 'categories'), orderBy('order')));
    if (snap.empty) {
      store.categories = [...DEFAULT_CATEGORIES];
      return store.categories;
    }
    const cats = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    store.categories = [{ ...DEFAULT_CATEGORIES[0] }, ...cats.filter((c) => c.id !== 'tous')];
    return store.categories;
  } catch (err) {
    console.warn('[MotoMoto] Catégories Firestore — fallback local.', err);
    store.categories = [...DEFAULT_CATEGORIES];
    return store.categories;
  }
}

export async function loadProductsFromFirestore(db) {
  if (!db || !FIREBASE_ENABLED) {
    store.products = [...DEMO_PRODUCTS];
    return store.products;
  }
  try {
    const { collection, getDocs, query, orderBy } =
      await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
    const snap = await getDocs(query(collection(db, 'products'), orderBy('name')));
    store.products = snap.docs.length
      ? snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      : [...DEMO_PRODUCTS];
    return store.products;
  } catch (err) {
    console.error('[MotoMoto] Erreur produits Firestore:', err);
    store.products = [...DEMO_PRODUCTS];
    return store.products;
  }
}

export const fmt = (p) => Number(p).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function showToast(msg, type = 'success') {
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', 'alert');
  el.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ️'}</span><span>${esc(msg)}</span>`;
  container.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 320); }, 2800);
}
