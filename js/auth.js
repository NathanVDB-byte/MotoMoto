/**
 * js/auth.js — MotoMoto
 * Firebase Auth + rôles (Custom Claims + fallback Firestore)
 */
import { firebaseConfig, FIREBASE_ENABLED } from './firebase-config.js';

let _app = null;
let _auth = null;
let _db = null;
let _currentUser = null;
let _userRole = null;
let _authReady = false;
const _listeners = [];
const _readyWaiters = [];

const ROLE_LABELS = {
  admin: 'Administrateur',
  acheteur: 'Acheteur',
  approvisionneur: 'Approvisionneur',
  modo: 'Modérateur',
};

export async function initFirebase() {
  if (!FIREBASE_ENABLED) {
    _authReady = true;
    return { auth: null, db: null };
  }
  if (_app) return { auth: _auth, db: _db };

  const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js');
  const {
    getAuth, onAuthStateChanged, signInWithEmailAndPassword,
    createUserWithEmailAndPassword, signOut, sendPasswordResetEmail,
  } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js');
  const { getFirestore } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');

  _app = initializeApp(firebaseConfig);
  _auth = getAuth(_app);
  _db = getFirestore(_app);

  onAuthStateChanged(_auth, async (user) => {
    _currentUser = user;
    if (user) {
      _userRole = await _resolveRole(user);
      await _ensureUserProfile(user, _userRole);
    } else {
      _userRole = null;
    }
    if (!_authReady) {
      _authReady = true;
      _readyWaiters.splice(0).forEach((fn) => fn());
    }
    _listeners.forEach((fn) => fn(_currentUser, _userRole));
  });

  window._mmAuth = {
    signIn: (email, pw) => signInWithEmailAndPassword(_auth, email, pw),
    signUp: (email, pw) => createUserWithEmailAndPassword(_auth, email, pw),
    signOut: () => signOut(_auth),
    resetPassword: (email) => sendPasswordResetEmail(_auth, email),
    getUser: () => _currentUser,
    getRole: () => _userRole,
    getDB: () => _db,
    onAuthChange: (fn) => { _listeners.push(fn); fn(_currentUser, _userRole); },
  };

  return { auth: _auth, db: _db };
}

/**
 * Création utilisateur par admin sans déconnecter la session courante.
 * Utilise une instance Firebase secondaire (pattern client-side).
 * En production : préférer Firebase Admin SDK côté serveur Debian.
 */
export async function createUserAsAdmin(email, password, profile = {}) {
  const { initializeApp, deleteApp } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js');
  const { getAuth, createUserWithEmailAndPassword } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js');
  const { doc, setDoc, serverTimestamp } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');

  const secondary = initializeApp(firebaseConfig, `Secondary_${Date.now()}`);
  const secondaryAuth = getAuth(secondary);
  const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
  await setDoc(doc(_db, 'users', cred.user.uid), {
    uid: cred.user.uid,
    email,
    displayName: profile.displayName || '',
    role: profile.role || 'acheteur',
    active: profile.active !== false,
    createdAt: serverTimestamp(),
  });
  await deleteApp(secondary);
  return cred.user;
}

async function _resolveRole(user) {
  try {
    const idTokenResult = await user.getIdTokenResult();
    if (idTokenResult.claims.role) return idTokenResult.claims.role;
  } catch (err) {
    console.warn('[MotoMoto] Custom Claims indisponibles.', err);
  }
  if (!_db) return 'acheteur';
  try {
    const { doc, getDoc } = await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
    const snap = await getDoc(doc(_db, 'users', user.uid));
    if (snap.exists() && snap.data().role) return snap.data().role;
  } catch (err) {
    console.warn('[MotoMoto] Fallback rôle Firestore.', err);
  }
  return 'acheteur';
}

async function _ensureUserProfile(user, role) {
  if (!_db) return;
  const { doc, getDoc, setDoc, serverTimestamp } =
    await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js');
  const ref = doc(_db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || '',
      role,
      active: true,
      createdAt: serverTimestamp(),
    });
  }
}

/** Attend le premier callback Firebase Auth (évite le faux « non connecté » au chargement). */
export function whenAuthReady() {
  if (_authReady) return Promise.resolve({ user: _currentUser, role: _userRole });
  return new Promise((resolve) => {
    _readyWaiters.push(() => resolve({ user: _currentUser, role: _userRole }));
  });
}

export function getCurrentUser() { return _currentUser; }
export function getCurrentRole() { return _userRole; }
export function getRoleLabel(role = _userRole) { return ROLE_LABELS[role] || role || '—'; }

export function requireRole(roles = []) {
  if (!_currentUser) return false;
  if (!roles.length) return true;
  return roles.includes(_userRole);
}

export function isAdmin() { return _userRole === 'admin'; }
export function canAccessAdminPanel() { return requireRole(['admin', 'approvisionneur', 'modo']); }
export function canEditProducts() { return requireRole(['admin', 'approvisionneur']); }
export function canDeleteProducts() { return requireRole(['admin']); }
export function canManageUsers() { return requireRole(['admin']); }
export function canModerate() { return requireRole(['admin', 'modo']); }
export function canManageOrders() { return requireRole(['admin', 'modo']); }
