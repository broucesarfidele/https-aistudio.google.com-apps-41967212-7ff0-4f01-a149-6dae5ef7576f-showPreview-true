# Spécification de sécurité Firestore — AGRI-D MARKET

## 1. Invariants de données (Eight Pillars)
1. **Isolation des coordonnées fournisseurs** : `suppliersPrivate` n'est lisible et modifiable que par l'équipe Pro (`isAdmin()`). Les acheteurs et vendeurs ne voient que `suppliersPublic`.
2. **Isolation du prix plancher** : `productCosts` est séparé de `products` et strictement réservé à `isAdmin()` ou au vendeur propriétaire (`ownerUserId == request.auth.uid`).
3. **Intégrité des rôles** : Aucun utilisateur ne peut s'attribuer le rôle `admin` sans être un administrateur amorcé vérifié (`broucesarfidele@gmail.com` ou `favorcompanies@gmail.com`) ou disposer d'un document `teamInvites` actif créé par un administrateur.
4. **Isolation PII** : `users` n'est listable que par `isAdmin()`. Un acheteur ou vendeur ne peut lire et modifier que son propre profil, sans toucher à `role`, `isActive`, `teamId`, `position` ou `email`.
5. **Monopole de négociation** : Les commandes (`orders`) ne peuvent être créées qu'avec le statut `'nouvelle'` par l'acheteur connecté (`customerUserId == request.auth.uid`). Seul `isAdmin()` peut modifier `status`, `negotiatedTotal`, ou `teamNote`, ou supprimer une commande.
6. **Validation stricte des produits vendeurs** : Un vendeur ne peut créer qu'un produit en attente (`approvalStatus == 'en_attente'`) avec son propre `ownerUserId`. Seul `isAdmin()` peut approuver un produit (`'approuve'`).
7. **Horodatage serveur** : `createdAt` et `updatedAt` sont exigés égaux à `request.time` sur création et `updatedAt == request.time` sur mise à jour (`createdAt` immuable).
8. **Listes sécurisées et bornées** : Chaque `allow list` sur une collection privée évalue `resource.data` (ex. `customerUserId == request.auth.uid` ou `ownerUserId == request.auth.uid`) ou exige `isAdmin()`.

## 2. Les 12 charges utiles hostiles ("Dirty Dozen")
1. **Auto-promotion admin** : `users/{uid}` create avec `{ role: "admin" }` depuis un compte non autorisé -> `PERMISSION_DENIED`.
2. **Champ fantôme (Shadow Update)** : `users/{uid}` update avec `{ name: "X", isActive: true, role: "admin" }` -> `PERMISSION_DENIED`.
3. **Usurpation d'e-mail non vérifié** : `request.auth.token.email == "broucesarfidele@gmail.com"` avec `email_verified: false` -> `PERMISSION_DENIED`.
4. **Lecture PII globale** : Acheteur exécutant `list` sur `users` -> `PERMISSION_DENIED`.
5. **Fuite fournisseur** : Acheteur lisant `suppliersPrivate/sup-nord` -> `PERMISSION_DENIED`.
6. **Fuite prix plancher** : Acheteur lisant `productCosts/prod-riz-25` -> `PERMISSION_DENIED`.
7. **Auto-approbation vendeur** : Vendeur créant `products/{id}` avec `approvalStatus: "approuve"` -> `PERMISSION_DENIED`.
8. **Usurpation commande** : Acheteur créant `orders/{id}` avec `customerUserId: "autre-uid"` -> `PERMISSION_DENIED`.
9. **Court-circuit statut commande** : Acheteur créant `orders/{id}` avec `status: "confirmee"` ou modifiant `negotiatedTotal` -> `PERMISSION_DENIED`.
10. **Empoisonnement d'ID** : Document ID de 500 caractères ou contenant des espaces/symboles -> `PERMISSION_DENIED`.
11. **Empoisonnement de tableau** : `items` > 50 éléments ou `priceTiers` > 20 éléments -> `PERMISSION_DENIED`.
12. **Horodatage falsifié** : `createdAt` ou `updatedAt` différent de `request.time` -> `PERMISSION_DENIED`.
