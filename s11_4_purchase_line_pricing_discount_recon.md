# S11.4 — Purchase Line / Pricing / Discount RECON

Status: read-only audit, no production code modified.

## 1. Modèle réel Achat / Ligne d'achat

Le flux d'achat actuellement visible dans le backend est le domaine `procurement`.

- Le modèle de ligne est `PurchaseOrderLine` : `productId`, `unit`, `orderedQuantity`, `receivedQuantity`, `unitPrice`, `status`.
- Le flux de création expose `CreatePurchaseOrderRequest.LineRequest` avec uniquement : `productId`, `unit`, `quantity`, `unitPrice`.
- Le frontend de réception (`receiving-create.page.ts`) contient seulement : produit, unité, quantité, prix unitaire.
- Aucun champ `discountRate`, `discountAmount`, `discountType`, `tva`, `taxRate`, `netAmount` ne figure dans la commande d'achat actuelle.

Sources de preuve :
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/procurement/domain/PurchaseOrderLine.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/procurement/domain/PurchaseOrderLine.java)
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/procurement/internal/PurchaseOrderService.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/procurement/internal/PurchaseOrderService.java)
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/procurement/api/dto/CreatePurchaseOrderRequest.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/procurement/api/dto/CreatePurchaseOrderRequest.java)
- [MyStocky/src/app/features/stock/pages/receiving/receiving-create.page.ts](MyStocky/src/app/features/stock/pages/receiving/receiving-create.page.ts)
- [MyStocky/src/app/features/stock/models/receiving.model.ts](MyStocky/src/app/features/stock/models/receiving.model.ts)

Conclusion :
- il existe bien un `unitPrice` porté par la ligne d'achat ;
- il n'existe pas de modèle persisté pour la remise ni pour la TVA au niveau de la ligne d'achat.

## 2. Source du prix appliqué

Le prix appliqué n'est pas un prix "courant du produit" recalculé à la lecture de la ligne.

- Le prix du produit est géré au niveau du produit via `ProductSummary.purchasePrice` et `ProductPricingConfig.purchaseTtc`.
- Le config UI affiche le prix d'achat produit TTC, puis convertit en HT via `VatService.toHT(...)`.
- La création de la commande d'achat accepte un `unitPrice` explicitement fourni par l'utilisateur, sans dépendance au prix courant du produit à l'instant de lecture.

Sources de preuve :
- [MyStocky/src/app/features/products/models/product.model.ts](MyStocky/src/app/features/products/models/product.model.ts)
- [MyStocky/src/app/features/products/components/product-pricing-config.component.ts](MyStocky/src/app/features/products/components/product-pricing-config.component.ts)
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/produit/PricingService.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/produit/PricingService.java)
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/pricing/PricingDomainService.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/pricing/PricingDomainService.java)

Conclusion :
- le prix de produit est un prix de référence de produit ;
- le `unitPrice` de la ligne d'achat est un prix de transaction, capturé dans la commande ;
- la ligne conserve donc un snapshot de prix de transaction, mais ce snapshot est seulement un montant brut, sans contexte fiscal ni remise.

## 3. Snapshot historique : OUI / NON

Réponse nuancée :

- Prix unitaire : OUI, au niveau de la ligne d'achat (`PurchaseOrderLine.unitPrice`), cette valeur est figée dans la ligne et ne dépend pas du produit après création.
- Remise : NON, il n'y a pas de champ de remise dans ce flux actuel.
- TVA : NON, il n'y a pas de TVA calculée ou persistée au niveau de la ligne d'achat dans le domaine `procurement`.

Autrement dit :

- le modèle actuel a un snapshot de prix unitaire ;
- il ne présente pas un snapshot complet de prix + remise + TVA + total de ligne.

## 4. Modèle de remise

Le système dispose d'un moteur de pricing générique, mais il n'est pas utilisé dans le flux d'achat `procurement` observé.

Le moteur de pricing contient :
- `PricingLine.discountType`
- `PricingLine.discountValue`
- `DiscountLineRule` applique : `raw = unitPrice × quantity`, puis `discountAmount = raw × discountValue / 100` pour un pourcentage.

Sources de preuve :
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/pricing/PricingLine.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/pricing/PricingLine.java)
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/pricing/DiscountLineRule.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/pricing/DiscountLineRule.java)
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/rule/DefaultDiscountOverlay.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/rule/DefaultDiscountOverlay.java)

Formule observée :

```text
brut = quantity × unitPrice
remise = brut × discountValue / 100   (si discountType = PERCENT)
net = brut - remise
```

En revanche, dans le flux d'achat réel, cette logique n'est pas persistée ni exposée dans le DTO de commande.

## 5. Remise relative vs absolue

Dans le moteur de pricing générique :
- `discountType` distingue `PERCENT` et `FIXED`.
- `discountValue` est la valeur saisie.
- `discountAmount` est calculé.

Les règles observées montrent bien la distinction :
- `%` → calcul de remise proportionnelle au brut ;
- `FIXED` → remise absolue déjà exprimée en montant.

Mais dans le flux `PurchaseOrder`, cette distinction n'est pas présente.

## 6. Formule réelle observée dans le code

Il y a deux niveaux à distinguer :

### A. Flux d'achat actuel (PurchaseOrder)
Le code observable ne calcule pas de remise ni de TVA au niveau de la ligne.
Le `unitPrice` est simplement mémorisé et la création de PO ne contient pas de calcul de total de ligne.

### B. Moteur de pricing générique (pricing engine)
Le moteur calculant les remises suit la logique suivante :

```text
raw = unitPrice × quantity
if discountType = PERCENT:
    discountAmount = raw × discountValue / 100
else if discountType = FIXED:
    discountAmount = discountValue
net = raw - discountAmount
```

La TVA est gérée à un niveau de produit / facture via `PricingDomainService` :
- `normalizeRate(...)` accepte des taux formés en % ou décimaux ;
- `compute(...)` produit `prixAchatHt`, `prixVenteTaxe` et `marge` ;
- `toTTC` et `toHT` de `PricingDomainService` montrent la logique HT/TTC.

Source :
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/pricing/PricingDomainService.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/pricing/PricingDomainService.java)

## 7. TVA : ordre et base de calcul

Le système de pricing produit montre clairement la convention suivante :

```text
Brut / HT
↓
Remise (si applicable)
↓
Net HT
↓
TVA calculée sur le net HT
↓
Total TTC
```

Les fonctions `toTTC` et `toHT` confirment bien la relation :

```text
TTC = HT × (1 + tauxTVA)
HT = TTC / (1 + tauxTVA)
```

Source :
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/pricing/PricingDomainService.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/pricing/PricingDomainService.java)

Le produit est également configuré en TTC à l'interface de gestion :
- le formulaire de prix produit affiche le TTC et calcule le HT associé ;
- cela confirme que l'UX produit manipule le prix TTC avec conversion HT implicitement.

Source :
- [MyStocky/src/app/features/products/components/product-pricing-config.component.ts](MyStocky/src/app/features/products/components/product-pricing-config.component.ts)

## 8. Arrondis

Le code montre que l'arrondi est réparti sur plusieurs composants, sans qu'un unique contrat de ligne soit imposé.

### Observé
- `PricingDomainService` utilise des `RoundingMode.HALF_UP` sur les taux, marges et TTC.
- `FactureTotalsService` totalise HT/TVA/TTC avec précision calculée selon le taux/HT de chaque ligne.
- `InvoiceWorkflowSupport` fixe la précision monétaire à 3 décimales pour les montants de POS.

Sources :
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/pricing/PricingDomainService.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/pricing/PricingDomainService.java)
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/facture/FactureTotalsService.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/facture/FactureTotalsService.java)
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/facture/InvoiceWorkflowSupport.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/facture/InvoiceWorkflowSupport.java)

Risques :
- `total ligne ≠ somme des composants` si le système mélange des arrondis ligne / facture / produit ;
- le flux `procurement` actuel ne fixe pas explicitement le niveau d'arrondi de la ligne d'achat.

## 9. Impact stock

Le flux de réception de commande ne calcule pas de remise ni de TVA sur la ligne d'achat. Il se contente de recevoir une quantité et un prix unitaire à l'étape de commande.

Le stock est ensuite traité comme une réception de quantité :
- `PurchaseOrder.receiveLine(index, quantity)` met à jour la quantité reçue ;
- la ligne conserve le prix unitaire initial ;
- le stock est incrémenté dans le flux de réception, pas recalculé à partir du produit.

Source :
- [MyStocky_backend/src/main/java/ch/sghaier/mystocky/procurement/domain/PurchaseOrder.java](MyStocky_backend/src/main/java/ch/sghaier/mystocky/procurement/domain/PurchaseOrder.java)

Conclusion :
- impact stock : quantité / emplacement / réception ;
- impact financier : pas encore modélisé comme ligne d'achat avec remise, TVA, et total net.

## 10. Divergences backend / frontend

### Backend
- Le domaine `procurement` porte un `unitPrice` dans la ligne.
- Les classes de pricing générique portent `discountType` / `discountValue` / `discountAmount`.
- La TVA est explicitement calculée dans le service de pricing / facture.

### Frontend
- Le formulaire d'achat/stock (`receiving-create.page.ts`) expose seulement `product`, `unit`, `quantity`, `unitPrice`.
- Il n'affiche aucun champ `remise %`, `remise montant`, `TVA`, `net`, `TTC` pour une ligne d'achat.

Résultat :
- le frontend ne reflète pas le moteur de pricing générique ;
- le flux d'achat en production est plus simple que le moteur de pricing de facture.

## 11. Risques d'incohérence

1. Le prix courant du produit n'est pas clairement distingué du prix de transaction de la ligne.
2. La remise n'est pas persistée dans le flux `procurement` actuel.
3. La TVA n'est pas explicitement portée par la ligne d'achat.
4. Un même produit peut avoir un `prixAchat` courant différent du `unitPrice` de la commande ancienne.
5. Sans règle de snapshot explicite, l'historique de coût est ambigu.
6. Le moteur de pricing générique est présent mais n'est pas connecté au flux achat observable.
7. L'UX ne montre pas explicitement le mauvais ou le bon contrat métier.

## 12. Corrections proposées

Avant toute correction de code, il faut explicitement décider le modèle métier cible :

1. La ligne d'achat doit-elle porter un snapshot de prix unitaire unique ?
2. La ligne d'achat doit-elle porter `discountRate` et/ou `discountAmount` ?
3. La ligne d'achat doit-elle porter `taxRate` et `netAmount` ?
4. La ligne d'achat doit-elle calculer `gross`, `discount`, `net`, `vat`, `total` de manière déterministe ?
5. La commande d'achat doit-elle utiliser le produit courant, ou un prix historique figé à la ligne ?

Le correctif technique attendu est un contrat explicite, avec les champs persistés côté ligne, plutôt qu'un calcul implicite à partir du produit.

## 13. Tests nécessaires

Avant toute refactorisation métier, ajouter des tests de comportement pour :

- snapshot du prix d'achat de ligne immuable après modification du produit ;
- remise en % vs remise absolue ;
- calcul HT / TVA / TTC ;
- arrondi final de la ligne ;
- cohérence entre quantité, prix unitaire, remise, TVA et total ;
- intégration commande d'achat → réception → stock ;
- stabilité du total de ligne sur modification du prix produit courant.

## 14. Verdict

Verdict technique actuel :

- Le flux `procurement` possède un snapshot de prix unitaire au niveau de la ligne (`unitPrice`).
- Le flux `procurement` ne porte pas un snapshot complet de remise + TVA + total de ligne.
- Le calcul de remise et de TVA existe dans le moteur de pricing générique, mais il n'est pas encore relié au modèle d'achat observable.
- L'UX d'achat actuel ne montre pas le prix snapshot, la remise, la TVA ni le total final de manière explicite.
- La décision métier doit être clarifiée avant toute correction UX ou calcul.

Conclusion opérationnelle :

Le point de risque majeur S11.4 n'est pas "le produit est recalculé à partir du courant" dans le flux `procurement` visible ; il est plutôt que le modèle actuel de ligne d'achat est incomplet et non explicitement normalisé entre prix, remise, TVA et total. Le correctif doit donc être un modèle métier clarifié et testé, puis seulement après cela des screens / UX de saisie peuvent être rendus explicites.
