/**
 * js/firebase-config.js — MotoMoto
 *
 * SÉCURITÉ :
 *  Ces clés sont publiques (client-side). La protection repose sur
 *  Firebase Auth + Firestore Security Rules (+ Custom Claims pour les rôles).
 *
 * COLLECTIONS FIRESTORE :
 *  - products    { name, brand, category, price, priceOld, stock, isPromo, promoPercent, … }
 *  - categories  { label, emoji, order, active }
 *  - users       { email, displayName, role, active, createdAt }
 *  - orders      { userId, items[], subtotal, shipping, total, status, customer, delivery, comment, createdAt }
 *
 * FIRESTORE SECURITY RULES (Firebase Console > Firestore > Rules) :
 * ──────────────────────────────────────────────────────────────────
 * rules_version = '2';
 * service cloud.firestore {
 *   match /databases/{database}/documents {
 *     match /products/{id} {
 *       allow read: if true;
 *       allow write: if request.auth != null &&
 *         request.auth.token.role in ['admin', 'approvisionneur'];
 *     }
 *     match /categories/{id} {
 *       allow read: if true;
 *       allow write: if request.auth != null && request.auth.token.role == 'admin';
 *     }
 *     match /users/{userId} {
 *       allow read: if request.auth != null &&
 *         (request.auth.uid == userId || request.auth.token.role == 'admin');
 *       allow create: if request.auth != null && request.auth.uid == userId;
 *       allow update: if request.auth != null &&
 *         (request.auth.uid == userId || request.auth.token.role == 'admin');
 *       allow delete: if request.auth != null && request.auth.token.role == 'admin';
 *     }
 *     match /orders/{orderId} {
 *       allow create: if request.auth != null;
 *       allow read: if request.auth != null &&
 *         (resource.data.userId == request.auth.uid ||
 *          request.auth.token.role in ['admin', 'modo']);
 *       allow update: if request.auth != null &&
 *         request.auth.token.role in ['admin', 'modo'];
 *       allow delete: if request.auth != null && request.auth.token.role == 'admin';
 *     }
 *   }
 * }
 *
 * CUSTOM CLAIMS — rôles (via script serveur Firebase Admin SDK) :
 *   Rôles : admin | acheteur | approvisionneur | modo
 */

export const firebaseConfig = {
  apiKey: 'AIzaSyAVluQUfX54Rl6ughAMBACnX088Y52VHsM',
  authDomain: 'motomoto-d50aa.firebaseapp.com',
  projectId: 'motomoto-d50aa',
  storageBucket: 'motomoto-d50aa.firebasestorage.app',
  messagingSenderId: '112514466397',
  appId: '1:112514466397:web:f8119784ceb35bd77dc3b4',
};

export const FIREBASE_ENABLED = true;
