# 🏍️ MotoMoto — E-commerce Pièces & Équipements Moto

> Site e-commerce auto-hébergé sur serveur Debian, en HTML/CSS/JS vanilla avec Firebase Firestore & Authentication.

---

## 📁 Architecture du projet

```
motomoto/
├── index.html              ← Boutique principale
├── admin.html              ← Back-office administration
├── checkout.html           ← Page commande (simulation)
├── promotions.html         ← Page promotions actives
├── css/
│   └── style.css           ← Design premium clair, responsive
├── js/
│   ├── firebase-config.js  ← Configuration Firebase (clés publiques)
│   ├── auth.js             ← Firebase Auth + gestion des rôles
│   ├── script.js           ← Logique boutique (produits, panier, filtres, favoris)
│   ├── admin.js            ← CRUD Firestore, gestion admin
│   └── checkout.js         ← Logique page commande
└── assets/
    └── (images, icônes)
```

---

## 🚀 Démarrage rapide

### Prérequis

- Serveur Debian avec Apache ou Nginx
- Compte Firebase (Firestore + Authentication activés)

### Installation

```bash
# Cloner ou déposer les fichiers dans le répertoire web
cp -r motomoto/ /var/www/html/motomoto

# Donner les droits
chown -R www-data:www-data /var/www/html/motomoto
chmod -R 755 /var/www/html/motomoto
```

### Configuration Nginx (exemple)

```nginx
server {
    listen 80;
    server_name motomoto.local;
    root /var/www/html/motomoto;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }
}
```

### Configuration Apache (exemple)

```apache
<VirtualHost *:80>
    ServerName motomoto.local
    DocumentRoot /var/www/html/motomoto
    <Directory /var/www/html/motomoto>
        AllowOverride All
        Require all granted
    </Directory>
</VirtualHost>
```

---

## 🔥 Configuration Firebase

Modifiez `js/firebase-config.js` avec vos propres clés Firebase :

```javascript
export const firebaseConfig = {
  apiKey: "VOTRE_API_KEY",
  authDomain: "VOTRE_PROJECT.firebaseapp.com",
  projectId: "VOTRE_PROJECT_ID",
  storageBucket: "VOTRE_PROJECT.firebasestorage.app",
  messagingSenderId: "VOTRE_SENDER_ID",
  appId: "VOTRE_APP_ID"
};
```

> **Ces clés sont publiques (client-side).** La sécurité repose sur les Firestore Security Rules et Firebase Auth.

---

## 🔐 Firestore Security Rules

Copiez ces règles dans **Firebase Console → Firestore → Règles** :

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    match /products/{id} {
      allow read: if true;
      allow write: if request.auth != null &&
        (request.auth.token.role == 'admin' ||
         request.auth.token.role == 'approvisionneur');
    }

    match /categories/{id} {
      allow read: if true;
      allow write: if request.auth != null &&
        (request.auth.token.role == 'admin' ||
         request.auth.token.role == 'approvisionneur');
    }

    match /orders/{id} {
      allow create: if request.auth != null;
      allow read: if request.auth != null &&
        (resource.data.userId == request.auth.uid ||
         request.auth.token.role == 'admin' ||
         request.auth.token.role == 'modo');
      allow update: if request.auth != null &&
        (request.auth.token.role == 'admin' ||
         request.auth.token.role == 'modo');
      allow delete: if request.auth != null &&
         request.auth.token.role == 'admin';
    }

    match /users/{userId} {
      allow read, write: if request.auth != null &&
        request.auth.uid == userId;
      allow read, write: if request.auth != null &&
        request.auth.token.role == 'admin';
    }
  }
}
```

---

## 👥 Rôles utilisateurs

| Rôle | Description | Accès admin |
|---|---|---|
| `admin` | Accès complet | ✅ Tout |
| `approvisionneur` | Gestion produits & catégories | ✅ Partiel |
| `modo` | Lecture & modération commandes | ✅ Lecture |
| `acheteur` | Client standard | ❌ Aucun |

### Attribuer un rôle à un utilisateur

Les rôles sont stockés dans Firestore `users/{uid}.role`.  
Pour que les Security Rules les appliquent via JWT, vous devez également écrire les **Custom Claims** Firebase Auth depuis votre serveur avec le Firebase Admin SDK :

```bash
# Installer le SDK Admin (Node.js)
npm install firebase-admin

# Exemple set-role.js
const admin = require('firebase-admin');
admin.initializeApp({ credential: admin.credential.applicationDefault() });

async function setRole(uid, role) {
  await admin.auth().setCustomUserClaims(uid, { role });
}
setRole('UID_DE_L_UTILISATEUR', 'admin');
```

---

## 📄 Pages du projet

### `index.html` — Boutique
- Catalogue produits chargé depuis Firestore (fallback démo si hors ligne)
- Filtres par catégorie, marque, prix, disponibilité
- Recherche textuelle en temps réel
- Système de favoris (Firestore si connecté, mémoire sinon)
- Drawer panier avec gestion des quantités
- Modal détail produit
- Auth Firebase (connexion / inscription)
- Bouton "Administration" dans le menu compte si rôle = `admin`

### `admin.html` — Administration
- Accessible uniquement aux rôles : `admin`, `approvisionneur`, `modo`
- **Dashboard** : statistiques Firestore
- **Produits** : CRUD complet + toggle promotion rapide
- **Catégories** : ajout/modification/suppression dynamique
- **Utilisateurs** : liste, changement de rôle, ajout manuel
- **Commandes** : liste, changement de statut, suppression

### `checkout.html` — Commande
- Récapitulatif du panier
- Livraison offerte dès 99€, sinon 6,90€
- Livraison Standard (3–5j) ou Express (24h, +9,90€)
- Formulaire adresse de livraison
- Simulation commande → écriture dans Firestore `orders`
- Confirmation affichée après soumission

### `promotions.html` — Promotions
- Affiche uniquement les produits `isPromo: true`
- Prix barré + prix actuel + pourcentage de réduction calculé
- Même système d'ajout au panier que l'index

---

## 🗄️ Structure Firestore

### Collection `products`
```json
{
  "name": "Plaquettes EBC HH FA213",
  "brand": "EBC Brakes",
  "category": "freinage",
  "price": 38.90,
  "priceOld": 49.90,
  "stock": 15,
  "sku": "EBC-FA213HH",
  "emoji": "🛑",
  "description": "...",
  "compatibilites": ["Yamaha MT-09", "Honda CBR600RR"],
  "image": null,
  "featured": true,
  "isNew": true,
  "isPromo": true,
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

### Collection `categories`
```json
{
  "label": "Freinage",
  "slug": "freinage",
  "emoji": "🛑",
  "order": 1
}
```

### Collection `orders`
```json
{
  "userId": "uid_ou_null",
  "email": "client@example.com",
  "items": [{ "id": "...", "name": "...", "qty": 2, "price": 38.90 }],
  "address": { "nom": "...", "prenom": "...", "rue": "...", "cp": "...", "ville": "..." },
  "delivery": "standard",
  "subtotal": 77.80,
  "shipping": 6.90,
  "total": 84.70,
  "status": "pending",
  "createdAt": "timestamp"
}
```

### Collection `users`
```json
{
  "uid": "firebase_uid",
  "email": "user@example.com",
  "displayName": "Jean Dupont",
  "role": "acheteur",
  "favorites": ["product_id_1", "product_id_2"],
  "createdAt": "timestamp"
}
```

---

## 🔧 Statuts de commande

| Statut | Description |
|---|---|
| `pending` | En attente de traitement |
| `processing` | En cours de préparation |
| `shipped` | Expédiée |
| `delivered` | Livrée |
| `cancelled` | Annulée |

---

## 📦 Mode démo (sans Firebase)

Si Firebase n'est pas configuré ou inaccessible, le site bascule automatiquement en **mode démo** :
- Produits locaux chargés depuis `script.js`
- Panier fonctionnel en mémoire
- Commandes simulées dans l'interface admin
- Toast informatif affiché

---

## 🛡️ Sécurité — bonnes pratiques

- ✅ Les clés Firebase client-side sont publiques par conception
- ✅ La vraie sécurité repose sur les **Firestore Security Rules**
- ✅ Les rôles sont vérifiés côté Firestore via Custom Claims JWT
- ⚠️ Pour les opérations admin sensibles (ex : créer un utilisateur), prévoir une API interne sur le serveur Debian avec le Firebase Admin SDK
- ⚠️ Ne jamais stocker de clé de service account dans les fichiers servis au client
- ✅ HTTPS fortement recommandé en production (Let's Encrypt sur Debian)

### HTTPS avec Let's Encrypt (recommandé)

```bash
apt install certbot python3-certbot-nginx
certbot --nginx -d votre-domaine.fr
```

---

## 🎨 Stack technique

| Technologie | Usage |
|---|---|
| HTML5 | Structure des pages |
| CSS3 vanilla | Design responsive, variables CSS, animations |
| JavaScript ES Modules | Logique applicative |
| Firebase Auth | Authentification utilisateurs |
| Firebase Firestore | Base de données temps réel |
| Font Awesome 6 | Icônes |
| Google Fonts (Bebas Neue + Inter) | Typographie |

---

## 📝 Licence

Projet privé — MotoMoto © 2026. Tous droits réservés.
