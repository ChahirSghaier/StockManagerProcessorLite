# SMP Backend Stabilization Audit

Date: 2026-05-17

## Objectif

Stabiliser progressivement le backend SMP sans casser le mÃ©tier existant. La prioritÃ© est de rendre les flux critiques prÃ©visibles, observables et extensibles: POS, stock, facture, paiement, audit, produits composÃ©s et multi-sites futur.

## Correction immÃ©diate appliquÃ©e

- `GET /api/admin/stock/locations/active` ne doit plus Ã©chouer Ã  cause d'un seul produit incohÃ©rent.
- `StockLocationAdminService` ignore et logge les produits/mouvements illisibles lors des agrÃ©gations d'emplacements.
- `GlobalExceptionHandler` logge maintenant les erreurs mÃ©tier `400` et `409` avec mÃ©thode + URI + message.
- Tests unitaires ajoutes sur `StockLocationAdminService`: un produit legacy incoherent ne bloque plus le resume des emplacements ni la liste des produits par emplacement.
- Tests critiques ajoutes/renforces sur `FactureService`: surpaiement simple, surpaiement batch atomique, retour sans emplacement et retour avec quantite excessive.
- Tests unitaires ajoutes sur `PosCashSessionService`: demande ouverture caisse, anti-duplication demande en attente, approbation admin, cloture/synchronisation, absence de session ouverte.
- Extraction progressive demarree: `FactureService` delegue maintenant paiement et retours vers `InvoicePaymentService` et `InvoiceReturnService` sans changer les endpoints ni les DTO frontend.
- Extraction poursuivie: helpers communs facture deplaces vers `InvoiceWorkflowSupport`, commandes facadees par `InvoiceCommandService`, lectures principales par `InvoiceQueryService`.
- Extraction commande etendue: creation, update, ajout/suppression ligne, annulation et suppression facture sont maintenant portes par `InvoiceCommandService`; `FactureService` conserve le contrat public pour les controllers.
- Nettoyage facade facture applique: `FactureService` ne porte plus les helpers legacy commande/retour/stock et conserve uniquement delegation, upload document/OCR et payload document.
- Lectures de liaison achat/vente isolees dans `InvoiceQueryService`: achats par produit, ventes liees, achats lies et comptage ventes produit.
- Lectures liees optimisees: les liaisons achat/vente produit utilisent maintenant des requetes Mongo ciblees (`type`, `statut`, `_id`, `lignes.produitId`) avec filtrage defensif en memoire, au lieu de parcourir toute la collection facture.
- Tests critiques relances apres extraction: facture service/controller, flux vente-stock, politique paiement et cash session POS.
- OCR facture simplifie en score-only: l'assistance conserve un score de confiance et n'expose plus les champs candidats comme donnees facture fiables.
- Nettoyage OCR applique: le controleur OCR de production est `OcrController` sans changer `/api/ocr/scan`; le fallback OCR indisponible est centralise dans `FactureOcrAssistanceService.buildUnavailableData(...)` et reutilise par les flux admin, agent et scan direct.
- Compatibilite legacy ajoutee sur `MovementType` pour relire les anciens mouvements Mongo (`PURCHASE_IN`, `TRANSFER_OUT`, etc.) sans casser les ecrans stock/audit.

## Risques dÃ©tectÃ©s

### Services trop volumineux

| Fichier | Taille approximative | Risque |
| --- | ---: | --- |
| `FactureService.java` | 353 lignes | Facade stabilisee: contrat public conserve, delegation vers services commande/query/paiement/retour. |
| `DashboardService.java` | 1769 lignes | Reste le plus gros bloc: analytics, cache, projection, agregations et optimisation decisionnelle. |
| `PdfExportGenerator.java` | 1001 lignes | Layout PDF, QR, cachet, fiscalite et rendu dans une seule classe. |
| `StockService.java` | 41 lignes | Facade stabilisee: logique de commande/lecture extraite. |
| `ProduitService.java` | 601 lignes | Produit, pricing, unites composees, fournisseurs, validations et mapping. |
| `StockLocationAdminService.java` | 609 lignes | Lecture, configuration, archivage, agregations produits/mouvements. |

### RequÃªtes Ã  surveiller

- Les lectures dashboard, charts, conformite, exports, audit admin, dictionnaire OCR et statistiques d'emplacements sont maintenant bornees ou paginees.
- Les exports produits/factures appliquent des filtres Mongo et une limite de securite pour eviter les extractions non maitrisees.
- Les historiques stock critiques conservent une pagination explicite; l'archivage emplacement garde un `count` exact sur les mouvements source/destination.
- Les scans `findAll()` restants ont ete supprimes des services applicatifs. Les seuls `findAllById(...)` conserves sont des lectures batch bornees par une liste d'identifiants fournie.

### Exceptions silencieuses

Les `catch (... ignored)` applicatifs ont ete nettoyes: les cas toleres sont maintenant traces en `trace/debug` ou geres explicitement par fallback metier.

Regle cible maintenue: chaque exception absorbee doit etre justifiee ou loggee en `trace/debug/warn` selon impact metier.

## Architecture cible progressive

### Modules mÃ©tier

- `stock`
  - `StockCommandService`: ajustement, entrÃ©e, sortie, transfert.
  - `StockQueryService`: lectures stock, emplacements, historique.
  - `StockMovementService`: crÃ©ation et audit mouvements.
  - `StockLocationService`: configuration, archivage, disponibilitÃ©.

- `facture`
  - `InvoiceCommandService`: crÃ©ation et validation facture.
  - `InvoicePaymentService`: paiement, statut, reste Ã  payer.
  - `InvoiceReturnService`: retour produit, remise stock.
  - `InvoiceQueryService`: listes, dÃ©tails, liaisons achat/vente.
  - `InvoicePdfService`: gÃ©nÃ©ration A4/ticket.

- `pos`
  - `CashSessionCommandService`: ouverture, approbation, clÃ´ture.
  - `CashSessionQueryService`: audit, filtres, pagination.
  - `CashMovementService`: mouvements cash.

- `produit`
  - `ProductCommandService`: crÃ©ation/Ã©dition.
  - `ProductQueryService`: catalogue, recherche, catÃ©gorie.
  - `ProductPricingService`: TVA, prix, unitÃ©s composÃ©es.
  - `ProductImageService`: upload, thumbnail, cache.

## Transactions critiques

Les opÃ©rations suivantes doivent rester transactionnelles et auditÃ©es:

- CrÃ©ation facture vente avec dÃ©crÃ©ment stock.
- Paiement facture avec mise Ã  jour statut.
- Retour facture avec remise stock sur emplacement explicite.
- Transfert stock entre emplacements.
- Ouverture/refus/approbation/clÃ´ture caisse POS.

## CohÃ©rence donnÃ©es Mongo

Le backend utilise MongoDB: il n'y a pas de `ManyToOne/OneToMany` JPA classique. La cohÃ©rence repose donc sur:

- IDs rÃ©fÃ©rencÃ©s explicitement (`factureId`, `produitId`, `sourcePurchaseInvoiceId`, `agentId`).
- Index Mongo sur champs de recherche frÃ©quents.
- Validations de prÃ©sence au moment des commandes.
- Audit logs pour chaque changement mÃ©tier critique.

### Index Ã  vÃ©rifier/renforcer

- `Facture`: `typeFacture`, `status`, `createdByUserId`, `dateEmission`, `numeroFacture`, `lignes.produitId`.
- `StockMovement`: `produitId`, `timestamp`, `localisationSource`, `localisationDestination`, `factureId`.
- `Produit`: `actif`, `categorieId`, `sku`, `codeBarres`.
- `PosCashSession`: `agentId`, `status`, `openedAt`, `sessionId`.

## Roadmap de refactor sans rupture

### Phase 1: Stabilisation

- Logguer les `400/409`.
- Rendre les endpoints de lecture tolÃ©rants aux donnÃ©es partielles.
- Ajouter tests ciblÃ©s sur paiement, retour, stock location, caisse.

### Phase 2: SÃ©paration commandes / requÃªtes

- Extraire `FactureService` en services orientÃ©s commande/requÃªte.
  - Etape initiale faite: paiement -> `InvoicePaymentService`, retours -> `InvoiceReturnService`.
  - Etape suivante faite: helpers communs facture -> `InvoiceWorkflowSupport`.
  - Etape suivante faite: facade commandes -> `InvoiceCommandService`, premieres lectures -> `InvoiceQueryService`.
  - Etape suivante faite: creation/update/lignes/annulation/suppression -> `InvoiceCommandService`.
  - Etape suivante faite: lectures liaison achat/vente + helpers associes -> `InvoiceQueryService`.
  - Etape suivante faite: retrait des helpers legacy inutilises dans `FactureService` et reduction de son constructeur.
  - OCR facture simplifie en mode score-only pour eviter l'exploitation automatique de champs mal extraits.
  - Nettoyage OCR fait: endpoint scan conserve, nom de controleur clarifie, fallback non bloquant partage et suppression des blocs dupliques de construction `OCRData`.
  - Les `findAll()` restants cote facture sont limites aux endpoints legacy/listing global ou au fallback repository pageable.
- Extraire `StockService` en `StockCommandService` + `StockQueryService`.
  - Etape initiale faite: `StockService` est une facade `IStockService`, les commandes stock sont portees par `StockCommandService`.
  - Etape initiale faite: regles de repartition physique par emplacement -> `StockLocationSupport`.
  - Etape initiale faite: construction des mouvements stock automatiques/fiscaux -> `StockMovementFactory`.
  - Etape suivante faite: lectures stock/historique/recent activity -> `StockQueryService`; `ProduitController` ne depend plus directement du repository stock movements.
  - Etape suivante faite: remplacement des `findAll()` lourds cote dashboard/export/audit par des requetes filtrees, paginees ou bornees.
- Extraire `DashboardService` vers des query services paginÃ©s.

### Phase 3: Performance

- Remplacer les `findAll()` lourds par requÃªtes filtrÃ©es.
  - Etape faite: audit admin passe par `MongoTemplate` avec filtres Mongo, `count`, `skip`, `limit`.
  - Etape faite: exports produits/factures passent par requÃªtes Mongo filtrÃ©es et limite de sÃ©curitÃ©.
  - Etape faite: dashboard/charts/conformite utilisent des fenÃªtres bornÃ©es/paginÃ©es et des filtres temporels repository au lieu de charger tous les documents.
  - Etape faite: statistiques emplacements bornent l'historique affichÃ© et gardent un `count` exact pour bloquer l'archivage si un mouvement existe.
  - Etape faite: dictionnaire OCR produits bornÃ© aux produits actifs rÃ©cents, cohÃ©rent avec l'OCR score-only.
  - Etape faite: suppression des `findAll()` restants dans services admin users, categories, factures legacy, dashboard et stock; remplacement par `MongoTemplate` filtre/limite ou repositories metier `findRecent...`.
- Ajouter projections Mongo pour dashboards.
- Ajouter pagination obligatoire sur historiques.

### Phase 4: Multi-sites

- Introduire `siteId` dans produits, stock movements, factures et sessions caisse.
- Ajouter stratÃ©gie de scope utilisateur par site.
- PrÃ©parer synchronisation POS par site/caisse.

## RÃ¨gle de dÃ©veloppement Ã  partir de maintenant

- Un controller ne contient pas de logique mÃ©tier.
- Une commande mÃ©tier critique doit Ãªtre transactionnelle, validÃ©e et auditÃ©e.
- Une lecture dashboard/audit doit Ãªtre paginÃ©e ou bornÃ©e.
- Une exception mÃ©tier doit produire un message clair et un log utile.
- Un endpoint de lecture ne doit pas Ã©chouer Ã  cause d'un seul document legacy incohÃ©rent.
