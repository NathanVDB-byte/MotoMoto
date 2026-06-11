/**
 * js/admin.js — MotoMoto — Administration Firestore complète
 */
import {
  initFirebase, createUserAsAdmin, canAccessAdminPanel,
  canEditProducts, canDeleteProducts, canManageUsers, canManageOrders,
  getRoleLabel,
} from './auth.js';
import {
  ORDER_STATUSES, ORDER_STATUS_LABELS, DEFAULT_CATEGORIES,
  fmt, esc, showToast, calcPromoPercent,
} from './store.js';

const ROLES = ['admin', 'acheteur', 'approvisionneur', 'modo'];

const state = {
  user: null, role: null, db: null, authReady: false,
  products: [], categories: [], users: [], orders: [],
  editingProductId: null, editingCategoryId: null,
  confirmCallback: null,
};

const $ = (id) => document.getElementById(id);

// ─── Accès ───────────────────────────────────────────────────────────────────

function hideAllScreens() {
  ['accessGuard', 'adminLoginScreen', 'accessDeniedScreen'].forEach((id) => $(id)?.classList.add('hidden'));
  $('adminApp')?.classList.add('hidden');
}

function showLogin() { hideAllScreens(); $('adminLoginScreen')?.classList.remove('hidden'); }
function showDenied() { hideAllScreens(); $('accessDeniedScreen')?.classList.remove('hidden'); }
function showApp() { hideAllScreens(); const a = $('adminApp'); a?.classList.remove('hidden'); a && (a.style.display = 'grid'); }

function handleAuth(user, role) {
  state.user = user; state.role = role; state.authReady = true;
  if (!user) return showLogin();
  if (!canAccessAdminPanel()) return showDenied();
  showApp();
  updateTopbar();
  applyRoleNav();
  refreshAll();
}

function updateTopbar() {
  if (!state.user) return;
  $('adminUserName').textContent = state.user.email || '—';
  $('adminUserRole').innerHTML = `<span class="role-badge role-badge--${state.role}">${esc(getRoleLabel(state.role))}</span>`;
  $('adminAvatar').textContent = (state.user.email || '?')[0].toUpperCase();
}

// ─── Navigation ──────────────────────────────────────────────────────────────

const PANEL_TITLES = {
  dashboard: 'Tableau de bord', 'products-list': 'Produits', 'product-add': 'Produit',
  categories: 'Catégories', promotions: 'Promotions', orders: 'Commandes', users: 'Utilisateurs',
};

function showPanel(id) {
  document.querySelectorAll('.admin-panel').forEach((p) => p.classList.remove('active'));
  document.querySelectorAll('.admin-nav-item').forEach((n) => n.classList.remove('active'));
  $(`panel-${id}`)?.classList.add('active');
  document.querySelector(`.admin-nav-item[data-panel="${id}"]`)?.classList.add('active');
  $('adminPageTitle').textContent = PANEL_TITLES[id] || 'Admin';
  closeAdminSidebar();
}

function applyRoleNav() {
  document.querySelectorAll('.admin-nav-item[data-roles]').forEach((el) => {
    const ok = (el.dataset.roles || '').split(',').includes(state.role);
    el.style.display = ok ? '' : 'none';
  });
  const qa = $('quickActions');
  if (qa) {
    const btns = [];
    if (canEditProducts()) btns.push('<button class="btn btn-primary btn-sm" data-panel="product-add">+ Produit</button>');
    if (canManageUsers()) btns.push('<button class="btn btn-secondary btn-sm" data-panel="users">Utilisateurs</button>');
    if (canManageOrders()) btns.push('<button class="btn btn-secondary btn-sm" data-panel="orders">Commandes</button>');
    qa.innerHTML = btns.join(' ') || '<span style="color:var(--text-faint)">Lecture seule</span>';
    qa.querySelectorAll('[data-panel]').forEach((b) => b.addEventListener('click', () => showPanel(b.dataset.panel)));
  }
}

function closeAdminSidebar() {
  $('adminSidebar')?.classList.remove('open');
  $('adminSidebarOverlay')?.classList.remove('open');
}

// ─── Modals ──────────────────────────────────────────────────────────────────

function openConfirm(title, msg, cb) {
  $('confirmTitle').textContent = title;
  $('confirmMsg').textContent = msg;
  state.confirmCallback = cb;
  $('confirmModal')?.classList.add('open');
  $('confirmModal')?.setAttribute('aria-hidden', 'false');
}

function closeConfirm() {
  $('confirmModal')?.classList.remove('open');
  $('confirmModal')?.setAttribute('aria-hidden', 'true');
  state.confirmCallback = null;
}

function openOrderModal(order) {
  const body = $('orderModalBody');
  if (!body) return;
  $('orderModalTitle').textContent = `Commande ${order.id?.slice(0, 8) || ''}`;
  const items = (order.items || []).map((i) => `<li>${esc(i.name)} × ${i.qty} — ${fmt(i.price * i.qty)}</li>`).join('');
  const c = order.customer || {};
  body.innerHTML = `
    <p><strong>Client :</strong> ${esc(c.firstName)} ${esc(c.lastName)} — ${esc(c.email)}</p>
    <p><strong>Adresse :</strong> ${esc(c.address)}, ${esc(c.zip)} ${esc(c.city)}</p>
    <p><strong>Livraison :</strong> ${esc(order.delivery?.label || '—')} — ${order.shipping === 0 ? 'Offerte' : fmt(order.shipping)}</p>
    <ul class="order-items-list">${items}</ul>
    <p><strong>Total TTC :</strong> ${fmt(order.total)}</p>
    ${order.comment ? `<p><strong>Commentaire :</strong> ${esc(order.comment)}</p>` : ''}
    <div class="form-group" style="margin-top:var(--sp-4)">
      <label class="form-label">Statut</label>
      <select class="form-select" id="orderStatusSelect">
        ${ORDER_STATUSES.map((s) => `<option value="${s}" ${order.status === s ? 'selected' : ''}>${ORDER_STATUS_LABELS[s]}</option>`).join('')}
      </select>
    </div>
    <button type="button" class="btn btn-primary" id="saveOrderStatus" data-id="${esc(order.id)}">Enregistrer le statut</button>`;
  body.querySelector('#saveOrderStatus')?.addEventListener('click', async () => {
    await updateOrderStatus(order.id, body.querySelector('#orderStatusSelect').value);
    closeOrderModal();
  });
  $('orderModal')?.classList.add('open');
  $('orderModal')?.setAttribute('aria-hidden', 'false');
}

function closeOrderModal() {
  $('orderModal')?.classList.remove('open');
  $('orderModal')?.setAttribute('aria-hidden', 'true');
}

// ─── Firestore helpers ─────────────────────────────────────────────────────────

async function fs() {
  return import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
}

async function refreshAll() {
  await Promise.all([loadProducts(), loadCategories(), loadOrders(), canManageUsers() && loadUsers()]);
  updateStats();
  populateCategorySelect();
}

function updateStats() {
  $('statProducts').textContent = state.products.length;
  $('statCategories').textContent = state.categories.filter((c) => c.id !== 'tous').length;
  $('statOrders').textContent = state.orders.length;
  $('statUsers').textContent = state.users.length;
}

// ─── Produits ────────────────────────────────────────────────────────────────

async function loadProducts() {
  if (!state.db) { state.products = []; renderProductsTable(); return; }
  try {
    const { collection, getDocs, query, orderBy } = await fs();
    const snap = await getDocs(query(collection(state.db, 'products'), orderBy('name')));
    state.products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.error(e); state.products = []; }
  renderProductsTable();
  renderPromoTable();
}

function populateCategorySelect() {
  const sel = $('fCategory');
  if (!sel) return;
  const cats = state.categories.filter((c) => c.id !== 'tous' && c.active !== false);
  sel.innerHTML = '<option value="">Choisir…</option>' + cats.map((c) => `<option value="${esc(c.id)}">${c.emoji || ''} ${esc(c.label)}</option>`).join('');
}

function renderProductsTable(filter = '') {
  const tbody = $('productsTableBody');
  if (!tbody) return;
  const q = filter.toLowerCase();
  const list = state.products.filter((p) => !q || `${p.name} ${p.brand}`.toLowerCase().includes(q));
  if (!list.length) { tbody.innerHTML = '<tr><td colspan="6">Aucun produit</td></tr>'; return; }
  tbody.innerHTML = list.map((p) => `
    <tr>
      <td><strong>${esc(p.name)}</strong><br><small>${esc(p.brand)}</small></td>
      <td>${esc(p.category)}</td>
      <td>${fmt(p.price)}</td>
      <td>${p.stock ?? 0}</td>
      <td>${p.isPromo ? '<span class="badge badge-promo">Oui</span>' : '—'}</td>
      <td class="td-actions">
        ${canEditProducts() ? `<button class="btn btn-ghost btn-sm btn-edit" data-id="${esc(p.id)}"><i class="fa-solid fa-pen"></i></button>` : ''}
        ${canDeleteProducts() ? `<button class="btn btn-danger btn-sm btn-del" data-id="${esc(p.id)}"><i class="fa-solid fa-trash"></i></button>` : ''}
      </td>
    </tr>`).join('');
  tbody.querySelectorAll('.btn-edit').forEach((b) => b.addEventListener('click', () => editProduct(b.dataset.id)));
  tbody.querySelectorAll('.btn-del').forEach((b) => b.addEventListener('click', () => {
    openConfirm('Supprimer ?', 'Action irréversible.', () => deleteProduct(b.dataset.id));
  }));
}

function editProduct(id) {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  state.editingProductId = id;
  $('editProductId').value = id;
  $('productFormTitle').textContent = 'Modifier le produit';
  $('fName').value = p.name || '';
  $('fBrand').value = p.brand || '';
  $('fSku').value = p.sku || '';
  $('fCategory').value = p.category || '';
  $('fPrice').value = p.price ?? '';
  $('fPriceOld').value = p.priceOld ?? '';
  $('fPromoPercent').value = p.promoPercent ?? '';
  $('fStock').value = p.stock ?? 0;
  $('fEmoji').value = p.emoji || '';
  $('fDesc').value = p.description || '';
  $('fCompat').value = (p.bikeCompatibility || []).join('\n');
  $('fImage').value = p.image || '';
  $('fFeatured').checked = !!p.featured;
  $('fIsNew').checked = !!p.isNew;
  $('fIsPromo').checked = !!p.isPromo;
  showPanel('product-add');
}

function resetProductForm() {
  state.editingProductId = null;
  $('productForm')?.reset();
  $('editProductId').value = '';
  $('productFormTitle').textContent = 'Ajouter un produit';
}

async function saveProduct(e) {
  e.preventDefault();
  if (!canEditProducts()) return;
  const data = {
    name: $('fName').value.trim(), brand: $('fBrand').value.trim(), sku: $('fSku').value.trim(),
    category: $('fCategory').value, price: parseFloat($('fPrice').value) || 0,
    priceOld: $('fPriceOld').value ? parseFloat($('fPriceOld').value) : null,
    promoPercent: $('fPromoPercent').value ? parseInt($('fPromoPercent').value, 10) : null,
    stock: parseInt($('fStock').value, 10) || 0, emoji: $('fEmoji').value.trim() || '🔧',
    description: $('fDesc').value.trim(),
    bikeCompatibility: $('fCompat').value.split('\n').map((s) => s.trim()).filter(Boolean),
    image: $('fImage').value.trim() || null,
    featured: $('fFeatured').checked, isNew: $('fIsNew').checked, isPromo: $('fIsPromo').checked,
  };
  if (!data.name || !data.brand || !data.category) { showToast('Champs obligatoires manquants.', 'error'); return; }
  if (!state.db) { showToast('Firebase requis.', 'error'); return; }
  try {
    const { doc, setDoc, addDoc, collection, serverTimestamp } = await fs();
    if (state.editingProductId) {
      await setDoc(doc(state.db, 'products', state.editingProductId), { ...data, updatedAt: serverTimestamp() }, { merge: true });
    } else {
      await addDoc(collection(state.db, 'products'), { ...data, createdAt: serverTimestamp() });
    }
    showToast('Produit enregistré.', 'success');
    resetProductForm();
    showPanel('products-list');
    await loadProducts();
    updateStats();
  } catch (err) { console.error(err); showToast('Erreur enregistrement.', 'error'); }
}

async function deleteProduct(id) {
  if (!canDeleteProducts() || !state.db) return;
  try {
    const { doc, deleteDoc } = await fs();
    await deleteDoc(doc(state.db, 'products', id));
    showToast('Produit supprimé.', 'success');
    await loadProducts();
    updateStats();
  } catch (e) { showToast('Erreur suppression.', 'error'); }
}

// ─── Catégories ──────────────────────────────────────────────────────────────

async function loadCategories() {
  if (!state.db) { state.categories = [...DEFAULT_CATEGORIES]; renderCategoriesTable(); return; }
  try {
    const { collection, getDocs, query, orderBy } = await fs();
    const snap = await getDocs(query(collection(state.db, 'categories'), orderBy('order')));
    state.categories = snap.empty ? [...DEFAULT_CATEGORIES] : [{ ...DEFAULT_CATEGORIES[0] }, ...snap.docs.map((d) => ({ id: d.id, ...d.data() }))];
  } catch (e) { state.categories = [...DEFAULT_CATEGORIES]; }
  renderCategoriesTable();
}

function renderCategoriesTable() {
  const tbody = $('categoriesTableBody');
  if (!tbody) return;
  const list = state.categories.filter((c) => c.id !== 'tous');
  tbody.innerHTML = list.map((c) => `
    <tr>
      <td><code>${esc(c.id)}</code></td>
      <td>${esc(c.label)}</td>
      <td>${c.emoji || '—'}</td>
      <td>${c.order ?? 0}</td>
      <td>${c.active !== false ? '✅' : '❌'}</td>
      <td class="td-actions">
        <button class="btn btn-ghost btn-sm cat-edit" data-id="${esc(c.id)}"><i class="fa-solid fa-pen"></i></button>
        ${!c.system ? `<button class="btn btn-danger btn-sm cat-del" data-id="${esc(c.id)}"><i class="fa-solid fa-trash"></i></button>` : ''}
      </td>
    </tr>`).join('');
  tbody.querySelectorAll('.cat-edit').forEach((b) => b.addEventListener('click', () => {
    const c = state.categories.find((x) => x.id === b.dataset.id);
    if (!c) return;
    state.editingCategoryId = c.id;
    $('editCategoryId').value = c.id;
    $('catId').value = c.id; $('catId').disabled = true;
    $('catLabel').value = c.label; $('catEmoji').value = c.emoji || ''; $('catOrder').value = c.order ?? 0;
  }));
  tbody.querySelectorAll('.cat-del').forEach((b) => b.addEventListener('click', () => {
    openConfirm('Supprimer la catégorie ?', 'Les produits liés ne seront pas supprimés.', () => deleteCategory(b.dataset.id));
  }));
}

function resetCategoryForm() {
  state.editingCategoryId = null;
  $('categoryForm')?.reset();
  $('editCategoryId').value = '';
  $('catId').disabled = false;
}

async function saveCategory(e) {
  e.preventDefault();
  if (!canManageUsers()) return;
  const id = ($('catId').value.trim() || '').toLowerCase().replace(/\s+/g, '-');
  const data = { label: $('catLabel').value.trim(), emoji: $('catEmoji').value.trim() || '📦', order: parseInt($('catOrder').value, 10) || 0, active: true };
  if (!id || !data.label) { showToast('ID et libellé requis.', 'error'); return; }
  if (!state.db) return;
  try {
    const { doc, setDoc, serverTimestamp } = await fs();
    await setDoc(doc(state.db, 'categories', state.editingCategoryId || id), { ...data, updatedAt: serverTimestamp() }, { merge: true });
    showToast('Catégorie enregistrée.', 'success');
    resetCategoryForm();
    await loadCategories();
    populateCategorySelect();
    updateStats();
  } catch (err) { showToast('Erreur catégorie.', 'error'); }
}

async function deleteCategory(id) {
  if (!state.db) return;
  try {
    const { doc, deleteDoc } = await fs();
    await deleteDoc(doc(state.db, 'categories', id));
    showToast('Catégorie supprimée.', 'success');
    await loadCategories();
    populateCategorySelect();
    updateStats();
  } catch (e) { showToast('Erreur suppression.', 'error'); }
}

// ─── Promotions ──────────────────────────────────────────────────────────────

function renderPromoTable() {
  const tbody = $('promoTableBody');
  if (!tbody) return;
  if (!state.products.length) { tbody.innerHTML = '<tr><td colspan="6">Aucun produit</td></tr>'; return; }
  tbody.innerHTML = state.products.map((p) => {
    const pct = calcPromoPercent(p);
    return `
    <tr data-id="${esc(p.id)}">
      <td>${esc(p.name)}</td>
      <td><input type="number" class="form-input promo-price" data-id="${esc(p.id)}" value="${p.price}" step="0.01" style="width:90px"></td>
      <td><input type="number" class="form-input promo-old" data-id="${esc(p.id)}" value="${p.priceOld || ''}" step="0.01" style="width:90px" placeholder="—"></td>
      <td><input type="number" class="form-input promo-pct" data-id="${esc(p.id)}" value="${p.promoPercent || pct || ''}" min="0" max="99" style="width:70px"></td>
      <td><input type="checkbox" class="promo-active" data-id="${esc(p.id)}" ${p.isPromo ? 'checked' : ''}></td>
      <td><button type="button" class="btn btn-primary btn-sm promo-save" data-id="${esc(p.id)}">Appliquer</button></td>
    </tr>`;
  }).join('');
  tbody.querySelectorAll('.promo-save').forEach((btn) => {
    btn.addEventListener('click', () => savePromoRow(btn.dataset.id));
  });
}

async function savePromoRow(id) {
  if (!canEditProducts() || !state.db) return;
  const row = document.querySelector(`tr[data-id="${id}"]`);
  if (!row) return;
  const price = parseFloat(row.querySelector('.promo-price')?.value) || 0;
  const priceOld = row.querySelector('.promo-old')?.value ? parseFloat(row.querySelector('.promo-old').value) : null;
  const promoPercent = row.querySelector('.promo-pct')?.value ? parseInt(row.querySelector('.promo-pct').value, 10) : null;
  const isPromo = row.querySelector('.promo-active')?.checked || false;
  try {
    const { doc, updateDoc, serverTimestamp } = await fs();
    await updateDoc(doc(state.db, 'products', id), { price, priceOld, promoPercent, isPromo, updatedAt: serverTimestamp() });
    showToast('Promotion mise à jour.', 'success');
    await loadProducts();
  } catch (e) { showToast('Erreur promo.', 'error'); }
}

// ─── Commandes ───────────────────────────────────────────────────────────────

async function loadOrders() {
  if (!state.db || !canManageOrders()) { state.orders = []; renderOrdersTable(); return; }
  try {
    const { collection, getDocs, query, orderBy } = await fs();
    let snap;
    try {
      snap = await getDocs(query(collection(state.db, 'orders'), orderBy('createdAt', 'desc')));
    } catch {
      snap = await getDocs(collection(state.db, 'orders'));
    }
    state.orders = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => {
      const da = a.createdAt?.toDate?.() || new Date(a.createdAt || 0);
      const db = b.createdAt?.toDate?.() || new Date(b.createdAt || 0);
      return db - da;
    });
  } catch (e) {
    const local = localStorage.getItem('mm_last_order');
    state.orders = local ? [JSON.parse(local)] : [];
  }
  renderOrdersTable();
}

function formatDate(ts) {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function renderOrdersTable() {
  const tbody = $('ordersTableBody');
  if (!tbody) return;
  if (!state.orders.length) { tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem">Aucune commande</td></tr>'; return; }
  tbody.innerHTML = state.orders.map((o) => {
    const c = o.customer || {};
    const st = ORDER_STATUS_LABELS[o.status] || o.status;
    return `
    <tr>
      <td><code>${esc(o.id?.slice(0, 8))}</code></td>
      <td>${esc(c.firstName || '')} ${esc(c.lastName || '')}<br><small>${esc(c.email || '')}</small></td>
      <td>${fmt(o.total)}</td>
      <td>${formatDate(o.createdAt)}</td>
      <td><span class="badge badge-${o.status === 'annulee' ? 'rupture' : 'stock'}">${esc(st)}</span></td>
      <td class="td-actions">
        <button class="btn btn-ghost btn-sm order-view" data-id="${esc(o.id)}"><i class="fa-solid fa-eye"></i></button>
        ${state.role === 'admin' ? `<select class="form-select order-status-quick" data-id="${esc(o.id)}" style="width:auto;font-size:12px">
          ${ORDER_STATUSES.map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${ORDER_STATUS_LABELS[s]}</option>`).join('')}
        </select>` : ''}
      </td>
    </tr>`;
  }).join('');
  tbody.querySelectorAll('.order-view').forEach((b) => {
    b.addEventListener('click', () => openOrderModal(state.orders.find((o) => o.id === b.dataset.id)));
  });
  tbody.querySelectorAll('.order-status-quick').forEach((sel) => {
    sel.addEventListener('change', () => updateOrderStatus(sel.dataset.id, sel.value));
  });
}

async function updateOrderStatus(id, status) {
  if (!canManageOrders() || !state.db) return;
  try {
    const { doc, updateDoc, serverTimestamp } = await fs();
    await updateDoc(doc(state.db, 'orders', id), { status, updatedAt: serverTimestamp() });
    showToast(`Statut : ${ORDER_STATUS_LABELS[status]}`, 'success');
    await loadOrders();
    updateStats();
  } catch (e) { showToast('Erreur statut.', 'error'); }
}

// ─── Utilisateurs ────────────────────────────────────────────────────────────

async function loadUsers() {
  if (!state.db || !canManageUsers()) return;
  try {
    const { collection, getDocs, query, orderBy } = await fs();
    const snap = await getDocs(query(collection(state.db, 'users'), orderBy('email')));
    state.users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderUsersTable();
    updateStats();
  } catch (e) { console.error(e); }
}

function renderUsersTable() {
  const tbody = $('usersTableBody');
  if (!tbody) return;
  tbody.innerHTML = state.users.map((u) => `
    <tr>
      <td>${esc(u.email)}</td>
      <td>${esc(u.displayName || '—')}</td>
      <td>
        <select class="form-select user-role-sel" data-uid="${esc(u.id)}" style="width:auto">
          ${ROLES.map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${getRoleLabel(r)}</option>`).join('')}
        </select>
      </td>
      <td><input type="checkbox" class="user-active-cb" data-uid="${esc(u.id)}" ${u.active !== false ? 'checked' : ''}></td>
      <td>
        <button class="btn btn-danger btn-sm user-del" data-uid="${esc(u.id)}" ${u.id === state.user?.uid ? 'disabled' : ''}><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>`).join('');
  tbody.querySelectorAll('.user-role-sel').forEach((sel) => {
    sel.addEventListener('change', () => updateUser(sel.dataset.uid, { role: sel.value }));
  });
  tbody.querySelectorAll('.user-active-cb').forEach((cb) => {
    cb.addEventListener('change', () => updateUser(cb.dataset.uid, { active: cb.checked }));
  });
  tbody.querySelectorAll('.user-del').forEach((btn) => {
    btn.addEventListener('click', () => openConfirm('Désactiver l\'utilisateur ?', 'Le profil Firestore sera marqué inactif.', () => updateUser(btn.dataset.uid, { active: false })));
  });
}

async function updateUser(uid, data) {
  if (!canManageUsers() || !state.db) return;
  try {
    const { doc, updateDoc, serverTimestamp } = await fs();
    await updateDoc(doc(state.db, 'users', uid), { ...data, updatedAt: serverTimestamp() });
    showToast('Utilisateur mis à jour. Synchronisez les Custom Claims côté serveur si nécessaire.', 'info');
    await loadUsers();
  } catch (e) { showToast('Erreur utilisateur.', 'error'); }
}

async function createUser(e) {
  e.preventDefault();
  if (!canManageUsers()) return;
  const email = $('newUserEmail').value.trim();
  const password = $('newUserPassword').value;
  const displayName = $('newUserName').value.trim();
  const role = $('newUserRole').value;
  if (password.length < 8) { showToast('Mot de passe trop court.', 'error'); return; }
  try {
    await createUserAsAdmin(email, password, { displayName, role });
    showToast(`Utilisateur ${email} créé.`, 'success');
    e.target.reset();
    await loadUsers();
  } catch (err) {
    console.error(err);
    showToast(err.code === 'auth/email-already-in-use' ? 'Email déjà utilisé.' : 'Erreur création.', 'error');
  }
}

// ─── Bindings ────────────────────────────────────────────────────────────────

function bindEvents() {
  document.querySelectorAll('.admin-nav-item[data-panel]').forEach((item) => {
    item.addEventListener('click', () => {
      if (item.dataset.roles && !item.dataset.roles.split(',').includes(state.role)) return;
      if (item.dataset.panel === 'product-add') resetProductForm();
      showPanel(item.dataset.panel);
    });
  });
  document.querySelectorAll('[data-panel]:not(.admin-nav-item)').forEach((el) => {
    el.addEventListener('click', () => showPanel(el.dataset.panel));
  });

  $('productForm')?.addEventListener('submit', saveProduct);
  $('productSearchAdmin')?.addEventListener('input', (e) => renderProductsTable(e.target.value));
  $('categoryForm')?.addEventListener('submit', saveCategory);
  $('catFormReset')?.addEventListener('click', resetCategoryForm);
  $('createUserForm')?.addEventListener('submit', createUser);

  $('adminLoginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    $('adminLoginError').textContent = '';
    try { await window._mmAuth.signIn($('adminEmail').value.trim(), $('adminPassword').value); }
    catch { $('adminLoginError').textContent = 'Identifiants incorrects.'; }
  });
  $('adminLogout')?.addEventListener('click', () => window._mmAuth?.signOut());

  $('confirmCancel')?.addEventListener('click', closeConfirm);
  $('confirmOk')?.addEventListener('click', async () => { if (state.confirmCallback) await state.confirmCallback(); closeConfirm(); });
  $('confirmModal')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeConfirm(); });
  $('orderModalClose')?.addEventListener('click', closeOrderModal);
  $('orderModal')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeOrderModal(); });

  $('adminSidebarToggle')?.addEventListener('click', () => {
    $('adminSidebar')?.classList.toggle('open');
    $('adminSidebarOverlay')?.classList.toggle('open');
  });
  $('adminSidebarOverlay')?.addEventListener('click', closeAdminSidebar);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeConfirm(); closeOrderModal(); closeAdminSidebar(); }
  });
}

async function init() {
  bindEvents();
  try {
    const { db } = await initFirebase();
    state.db = db;
    window._mmAuth?.onAuthChange(handleAuth);
  } catch (e) {
    showLogin();
  }
  setTimeout(() => { if (!state.authReady) showLogin(); }, 8000);
}

document.addEventListener('DOMContentLoaded', init);
