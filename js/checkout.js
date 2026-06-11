/**
 * js/checkout.js — MotoMoto — Commande simulée → Firestore orders
 */
import { initFirebase, whenAuthReady } from './auth.js';
import {
  getCart, clearCart, cartSubtotal, calcShipping, SHIPPING, fmt, esc, showToast,
} from './store.js';

const TVA_RATE = 0.2;

function calcTotals(cart, deliveryMode) {
  const subtotalTTC = cartSubtotal(cart);
  const subtotalHT = subtotalTTC / (1 + TVA_RATE);
  const tva = subtotalTTC - subtotalHT;
  const shipping = calcShipping(subtotalTTC, deliveryMode);
  const total = subtotalTTC + shipping;
  return { subtotalHT, tva, subtotalTTC, shipping, total };
}

function renderSummary() {
  const cart = getCart();
  if (!cart.length) return;

  const delivery = document.querySelector('input[name="delivery"]:checked')?.value || 'standard';
  const t = calcTotals(cart, delivery);

  document.getElementById('summaryItems').innerHTML = cart.map((i) => `
    <div class="summary-item">
      <span>${esc(i.name)} × ${i.qty}</span>
      <span>${fmt(i.price * i.qty)}</span>
    </div>`).join('');

  document.getElementById('sumSubHT').textContent = fmt(t.subtotalHT);
  document.getElementById('sumTVA').textContent = fmt(t.tva);
  document.getElementById('sumShipping').textContent = t.shipping === 0 ? 'Offerte' : fmt(t.shipping);
  document.getElementById('sumTotal').textContent = fmt(t.total);

  const note = document.getElementById('shippingNote');
  if (note) {
    const remaining = SHIPPING.FREE_THRESHOLD - t.subtotalTTC;
    note.textContent = t.shipping === 0
      ? '✓ Livraison offerte (commande ≥ 99 €)'
      : (remaining > 0 ? `Plus que ${fmt(remaining)} pour la livraison offerte` : '');
  }
}

function hideCheckoutLoading() {
  document.getElementById('checkoutLoading')?.classList.add('hidden');
}

function showCheckoutForm(user) {
  hideCheckoutLoading();
  document.getElementById('checkoutLoginGate')?.classList.add('hidden');
  document.getElementById('checkoutFormWrap')?.classList.remove('hidden');

  const emailEl = document.getElementById('cEmail');
  if (emailEl && user?.email) emailEl.value = user.email;

  renderSummary();
}

function showLoginGate() {
  hideCheckoutLoading();
  document.getElementById('checkoutLoginGate')?.classList.remove('hidden');
  document.getElementById('checkoutFormWrap')?.classList.add('hidden');
}

async function submitOrder(e) {
  e.preventDefault();
  const cart = getCart();
  if (!cart.length) return;

  const { user } = await whenAuthReady();
  if (!user) { showLoginGate(); showToast('Connectez-vous pour valider.', 'info'); return; }

  const delivery = document.querySelector('input[name="delivery"]:checked')?.value || 'standard';
  const t = calcTotals(cart, delivery);

  const order = {
    userId: user.uid,
    items: cart.map((i) => ({ id: i.id, name: i.name, brand: i.brand, price: i.price, qty: i.qty })),
    subtotalHT: Math.round(t.subtotalHT * 100) / 100,
    tva: Math.round(t.tva * 100) / 100,
    subtotalTTC: Math.round(t.subtotalTTC * 100) / 100,
    shipping: t.shipping,
    total: Math.round(t.total * 100) / 100,
    delivery: { mode: delivery, label: delivery === 'express' ? 'Express' : 'Standard' },
    customer: {
      firstName: document.getElementById('cFirstName').value.trim(),
      lastName: document.getElementById('cLastName').value.trim(),
      email: document.getElementById('cEmail').value.trim(),
      phone: document.getElementById('cPhone').value.trim(),
      address: document.getElementById('cAddress').value.trim(),
      zip: document.getElementById('cZip').value.trim(),
      city: document.getElementById('cCity').value.trim(),
    },
    comment: document.getElementById('cComment').value.trim(),
    status: 'en_attente',
    paymentMode: 'simulation',
    createdAt: new Date().toISOString(),
  };

  const db = window._mmAuth?.getDB();
  let orderId = `SIM-${Date.now()}`;

  if (db) {
    try {
      const { collection, addDoc, serverTimestamp } =
        await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
      const ref = await addDoc(collection(db, 'orders'), { ...order, createdAt: serverTimestamp() });
      orderId = ref.id;
    } catch (err) {
      console.error('[MotoMoto] Erreur commande Firestore:', err);
      showToast('Erreur Firestore — commande sauvegardée localement.', 'error');
      localStorage.setItem('mm_last_order', JSON.stringify({ ...order, id: orderId }));
    }
  } else {
    localStorage.setItem('mm_last_order', JSON.stringify({ ...order, id: orderId }));
  }

  clearCart();
  document.getElementById('checkoutFormWrap')?.classList.add('hidden');
  document.getElementById('checkoutLoginGate')?.classList.add('hidden');
  document.getElementById('checkoutSuccess')?.classList.remove('hidden');
  document.getElementById('orderNumber').textContent = orderId;
  showToast('Commande validée (simulation).', 'success');
}

function bindCheckoutLogin() {
  document.getElementById('checkoutLoginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('checkoutLoginError');
    if (errEl) errEl.textContent = '';
    const email = document.getElementById('checkoutLoginEmail').value.trim();
    const pw = document.getElementById('checkoutLoginPassword').value;
    try {
      await window._mmAuth.signIn(email, pw);
      const { user } = await whenAuthReady();
      showCheckoutForm(user);
      showToast('Connecté — vous pouvez finaliser la commande.', 'success');
    } catch {
      if (errEl) errEl.textContent = 'Email ou mot de passe incorrect.';
    }
  });
}

async function init() {
  if (!getCart().length) {
    window.location.href = 'index.html';
    return;
  }

  await initFirebase();
  bindCheckoutLogin();

  const { user } = await whenAuthReady();

  if (user) {
    showCheckoutForm(user);
  } else {
    showLoginGate();
  }

  document.querySelectorAll('input[name="delivery"]').forEach((r) => {
    r.addEventListener('change', renderSummary);
  });
  document.getElementById('checkoutForm')?.addEventListener('submit', submitOrder);
}

document.addEventListener('DOMContentLoaded', init);
