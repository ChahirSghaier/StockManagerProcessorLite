# SMP Frontend Roadmap

## Fichiers de pilotage obligatoires

Chaque lot frontend doit se guider par ces fichiers:

1. `docs/system_design.md`
   - Contrat technique Unit Hierarchy Engine, endpoints, audit et flux conversion/prix.
   - Source de vérité pour toute feature stock/unite/facture.

2. `docs/frontend-roadmap.md`
   - Definit l'ordre des lots.
   - Trace les pages deja alignees et les pages restantes.
   - Precise les endpoints backend branches ou encore a brancher.

3. `docs/design-system.md`
   - Definit la grammaire UI officielle SMP.
   - Toute nouvelle page doit utiliser les composants partages et les tokens SMP.
   - Aucune page ne doit introduire un style isole hors design system.

4. `../BUILD_STATUS.md`
   - Trace le dernier etat de build valide.
   - Doit etre mis a jour apres chaque lot significatif.
   - Sert de garde-fou avant de passer au lot suivant.

## Phase 1 - Socle desktop stable
Etat: en cours.
- Ionic Angular Desktop installe.
- Electron scaffold installe.
- Setup wizard branche sur `/api/setup/status`, `/api/setup/owner` et `/api/setup/complete`.
- Setup wizard restructure: serveur local -> pack -> comptes initiaux.
- Setup initial cree proprietaire + agent, et caissier uniquement en pack Premium.
- Politique pack frontend centralisee: modules Premium ignores automatiquement en Standard, meme si une ancienne configuration locale les contient.
- Login branche sur `/api/auth/login`.
- Shell desktop avec sidebar collapsible.
- Root Angular utilise `router-outlet` standard.
- Le scroll ERP est localise dans le shell `.main`.
- La topbar ERP n'est pas sticky et disparait naturellement pendant le scroll.
- Login est plein ecran sans scroll parasite.
- Setup utilise une seule zone de scroll locale quand son contenu depasse.
- Theme light/dark/system.
- Notifications globales pour ecritures API.

## Phase 2 - Alignement backend complet
Objectif: remplacer les placeholders par les vrais endpoints stabilises.

1. Dashboard
   - KPIs stock/factures/caisse.
   - Drill-down vers composants standalone.
   - Audit recent pagine.
   Etat courant:
   - Structure dashboard operationnelle en place et alignee avec le design system SMP.
   - Actions rapides vers produits, factures et POS management.
   - KPI branches sur `/api/dashboard`.
   - Activite recente branchee sur `/api/dashboard/activities`.
   - Syntheses stock/top produits branchees sur `/api/charts/all`.
   - Contexte role Admin/Agent ajoute dans le dashboard.
   - Dashboard Agent recentre sur sa propre session journaliere: factures, paiements, retours et montant encaisse du jour.
   - Dashboard Admin Premium conserve la supervision caisse POS: demandes d'ouverture, sessions caisse et alertes registres.
   - Le shell charge le contexte metier de session: Agent Standard via session journaliere, Admin Premium via demandes caisse en attente.
   - Distribution factures et tendance CA affichees avec des charts compacts non decoratifs.
   - Supervision admin ajoutee: actions recentes via `/api/audits`, demandes caisse via `/api/admin/pos/cash-sessions` et alertes registres via `/api/admin/pos/cash-registers`.
   - Actions rapides dashboard pour approuver/refuser une ouverture caisse sans quitter la page.
   - Dashboard drill-down Phase 3:
     - top produits vers detail produit et mouvement produit,
     - repartition stock vers detail emplacement quand le code/label correspond a un emplacement actif,
     - distribution factures vers journal facture decisionnel avec `focus`,
     - emplacements actifs charges via `/api/admin/stock/locations/active` pour rendre les charts stock actionnables.
   - Drill-downs dashboard contextualises:
     - les liens transmettent `period` et `source`,
     - les mouvements produit gardent le contexte achat/vente/transfert,
     - le detail emplacement garde le contexte periode/source,
     - le journal facture combine `focus`, `period` et `source`.

2. Produits
   - Detail produit standalone.
   - Mouvement produit standalone.
   - Pricing compose piece/carton/palette standalone.
   - Stock par emplacement standalone.
   - Historique achat/vente par produit standalone.

   Etat courant:
   - Shell produits aligne avec le design system SMP.
   - Detail produit standalone ajoute sur `/app/products/:productId`.
   - Detail produit affiche identite, image/initiales, SKU, code-barres, categorie, KPI prix/stock/TVA et actions rapides.
   - Detail produit enrichi avec edition metier non monolithique:
     - fiche identite/categorie via `PUT /api/produits/{id}`,
     - tarification via `PATCH /api/produits/{id}/pricing`,
     - stock conserve en workflow mouvements entree/sortie/transfert.
   - Detail produit enrichi avec tracabilite stock/facture:
     - mouvements produit recents via `/api/produits/{id}/stock-movements`,
     - total entrees/achats,
     - total sorties/ventes,
     - transferts,
     - factures liees,
     - emplacements impactes,
     - liens vers detail facture achat/vente lorsque `referenceId` existe.
   - Cycle de vie produit clarifie: en stock, en commande, rupture.
   - Panneaux standalone pricing, stock, emplacement et **unités** disponibles.
   - Page standalone Admin `/app/products/:productId/units` pour hiérarchie piece/carton/palette, prix indépendants et aperçu stock multi-unités (`GET/PUT /api/produits/{id}/unit-hierarchy`, `GET stock-availability`).
   - Recherche dynamique par nom, SKU et code-barres.
   - UX scanner clavier alignee avec la recherche manuelle: validation Entree, feedback immediat, selection automatique si correspondance exacte.
   - Aucun ID technique n'est expose dans l'interface produit.
   - Composant reutilisable `product-business-search` ajoute pour unifier recherche manuelle et scanner.
   - Affichage images produit centralise via `ProductImageService`: les IDs image backend sont resolus en miniatures Blob via `HttpClient`, avec cache memoire et JWT intercepteur.
   - `ProductImageService` expose aussi `list`, `upload` et `delete` pour unifier l'ajout/modification/suppression photo produit.
   - `ProductImageService` expose `thumbnailByProductId$` pour les ecrans metier qui ne recoivent que `productId` depuis un endpoint stock.
   - `app-product-image-manager` est maintenant le composant metier unique pour les photos produit:
     - creation produit: staging puis upload apres creation backend,
     - detail produit: listing, miniatures Blob/JWT et suppression,
     - aucune URL image brute n'est reconstruite dans les pages.
   - Repository produit conserve `imageIds` comme source technique et evite d'utiliser un ID image comme URL brute.
   - Catalogue produits pagine cote UI via `ProductFacadeService`: page, taille, total pages et recherche sticky pour eviter une liste infinie difficile a exploiter.
   - Catalogue produits allege: il affiche recherche, liste, image et resume actionnable, sans dupliquer les blocs tarification/stock/emplacements deja presents dans la fiche detail.
   - Page standalone Admin `/app/products/categories` ajoutee pour consommer le CRUD categories:
     - creation,
     - modification,
     - suppression si categorie vide,
     - recherche categorie,
     - lecture paginee des produits classes par categorie via `/api/categories/{id}/produits`.
     - reclassement d'un produit vers la categorie courante via recherche/scan metier et `PATCH /api/categories/{id}/produits`.
   - Creation produit remplace le champ technique `Categorie ID` par un select categorie alimente par `/api/categories/all`.
   - Differenciation produits par role:
     - Admin: creation produit, import, configuration prix et audit stock.
     - Agent: recherche/scan, consultation, vente rapide et mouvement terrain.
     - Caissier: module produits Ionic retire; le POS caissier reste Flutter Premium.
   - Route creation produit protegee Admin uniquement; catalogue/detail produits proteges Admin/Agent.

3. Factures
   - Purchase Invoice wizard standalone.
   - Sales Invoice wizard standalone.
   - PDF A4 unique achat/vente.
   - Recu/ticket selon contexte.
   - Retour facture standalone.

   Etat courant:
   - Shell factures aligne avec le design system SMP.
   - Shell factures compacte: suppression des KPI/process panels avant le travail actif, actions metier directes Vente/Achat/Retour/Impression/Historique.
   - Journal facture separe du workflow actif et branche sur la page dediee `/app/invoices/history`.
   - Journal facture structure par classification rapide: ventes, achats, retours, paiements, brouillons et annulations.
   - Process panel facture ajoute pour expliciter achat -> vente -> retour -> PDF A4.
   - Page achat restructuree en largeur desktop: metadonnees horizontales, lignes achat au centre, document/OCR/validation en panneau lateral et ajout ligne avec focus automatique.
   - Page achat ajoute un Smart Sticky Action Dock pour lancer `Brouillon + OCR` puis `Valider entree stock` sans scroll long.
   - Workflow achat branche sur backend reel:
     - `POST /api/factures` en `creationEnAttente=true` pour creer un brouillon sans impact stock.
     - `POST /api/factures/{id}/upload` pour joindre le justificatif fournisseur et recuperer `ocrData` score-only.
     - `PUT /api/factures/{id}` en `creationEnAttente=false` pour valider l'achat et declencher l'entree stock backend.
   - Upload achat limite cote UI a PDF/JPG/PNG et 10 MB, aligne avec la validation backend.
   - Score OCR achat affiche depuis `ocrData.confianceGlobale` / `ocrData.metadonnees.scoreConfiance`, avec avertissements OCR visibles.
   - Achat Agent securise cote UI: les lignes libres non liees a un produit stock bloquent le brouillon avant l'erreur backend.
   - Achat fournisseur debloque cote UX: actions brouillon/OCR et validation restent cliquables pour afficher un message metier precis au lieu d'un bouton silencieusement desactive.
   - Achat fournisseur demarre sans fausses lignes exemples: l'utilisateur ajoute ou lie explicitement les lignes achat avant validation.
   - Page standalone Admin `/app/invoices/purchase/:invoiceId` ajoutee pour relire une facture achat validee:
     - document fournisseur,
     - score OCR et avertissements,
     - lignes produit/emplacement,
     - totaux backend,
     - impact stock `IN`.
   - Detail achat Admin professionnalise:
     - ouverture document via Blob `HttpClient` pour conserver le JWT,
     - timeline document -> OCR -> totaux backend -> stock IN,
     - KPI quantite entree et lignes liees produit,
     - liens directs vers les produits lies,
     - regroupement impact stock par emplacement.
   - Page standalone `/app/invoices/sale/:invoiceId` ajoutee pour relire une facture vente:
     - lignes sortie stock,
     - paiements,
     - retours actifs,
     - recu PDF,
     - impact stock `OUT`.
   - Historique facture ouvre le detail achat Admin pour les factures `ACHAT`; les factures `VENTE` ouvrent le detail vente avec action retour produit dediee.
   - Journal facture Phase 3 enrichi:
     - KPI visibles sur la page courante,
     - factures a encaisser,
     - stock impacte,
     - retours actifs,
     - montants payes/restants,
     - actions compactes detail + retour.
   - Journal facture filtre par contexte persistant:
     - `focus`, `period`, `source`, `dateFrom`, `dateTo`,
     - filtres synchronises avec les query params,
     - `source/dateFrom/dateTo` transmis au backend `/api/factures` quand disponibles.
   - Page vente restructuree en experience ERP/POS large: lignes facture au centre, encaissement lateral et ajout manuel uniquement en fin de grille.
   - Page vente ajoute un Smart Sticky Action Dock pour valider le paiement, generer le recu ou lancer une nouvelle vente sans remonter toute la page.
   - Invoice Workspace finalise:
     - recherche/scan produit dans un composer normal qui ne masque plus les lignes au scroll,
     - action unique `+ Ajouter un article` disponible apres la derniere ligne pour eviter la duplication visuelle,
     - lignes facture basculees en grille ERP compacte pour afficher plus d'articles visibles,
     - largeur responsive sidebar-aware avec `minmax(0, 1fr)` et panels lateraux clampes,
     - shell ERP aligne a gauche sans `max-width` centre pour supprimer le vide lateral quand la sidebar est ouverte/fermee,
     - route enfant facture isolee dans une scene pleine largeur pour eviter l'injection du workflow vente/achat dans une colonne de synthese,
     - host Angular facture force en pleine largeur pour eviter l'effet de composant centre/etroit dans le shell ERP,
     - ratio desktop facture reequilibre en faveur des lignes metier, avec colonne laterale secondaire mais toujours exploitable,
     - colonnes lignes facture rendues flexibles pour eviter que la zone encaissement cache une partie du tableau,
     - colonne droite facture conservee sur desktop pour exploiter l'espace encaissement/document au lieu de basculer trop tot en une colonne,
     - boutons metier facture renforces visuellement: hauteur, centrage et ombre d'action primaire,
     - zone de traitement facture aerÃ©e avec bande workflow interne, lignes hautes et champs plus confortables,
     - lignes facture sans scroll horizontal desktop: colonnes Produit/Emplacement/Qte/Unite/Prix/TVA/Total/Action alignees,
     - TVA compressible quand la largeur utile se reduit avec sidebar ouverte; Produit, Emplacement, Qte, Prix et Total restent prioritaires,
     - ligne manuelle marquee `Saisie libre` pour faciliter la saisie directe,
     - liaison produit inline depuis une ligne libre: recherche catalogue par designation, suggestions metier, remplissage automatique prix/unite et focus quantite,
     - UX ligne facture recentree sur la productivite ERP: hauteur reduite, champs alignes sous les entetes et suppression du panneau stock multi-niveaux dans chaque ligne,
     - focus clavier ameliore: produit -> quantite -> prix -> encaissement ou validation,
     - header facture simplifie pour eviter la duplication d'actions,
     - styles communs facture centralises dans `styles.css` pour garder les budgets CSS sous controle.
   - Page vente utilise `product-business-search`: scan/recherche ajoute une ligne panier ou incremente la quantite existante.
   - Page vente branchee sur le contrat backend reel: `POST /api/factures` puis `PATCH /api/factures/{id}/paiement`.
   - Validation paiement activee: creation vente en `EN_ATTENTE`, paiement final/partiel, passage au recu et export PDF/recu.
   - Encaissement corrige: le montant recu reste UI, le montant envoye au backend est plafonne au reste a payer pour gerer correctement le rendu monnaie.
   - Modes paiement rendus en cartes horizontales larges; le pave numerique POS n'apparait que pour `ESPECES`.
   - Mode encaissement Tunisie: `TICKET_RESTAURANT` est un mode API natif; l UI propose les valeurs fixes 6, 7, 8, 10 et 20 DT, quantite et identifiants optionnels.
   - Pave numerique POS extrait en composant partage `app-numeric-pad` pour reutilisation dans les futurs workflows encaissement/retour/cloture.
   - Lignes vente editables avant validation: quantite, prix unitaire et emplacement explicite.
   - Page retour facture standalone ajoutee et branchee sur `/api/factures/{id}/retours`.
   - Page retour facture propose maintenant une selection metier depuis les factures recentes, filtrable par numero/partenaire/statut, sans demander d'ID visible.
   - Retour partiel enrichi avec saisie tactile de quantite via `app-numeric-pad`.
   - Retour facture Phase 3 enrichi:
     - lecture impact stock `Retour client -> IN` / `Retour fournisseur -> OUT`,
     - lignes retournables visibles,
     - quantite deja retournee par ligne,
     - blocage UX des lignes totalement retournees,
     - montant retours/avoirs actifs.
   - Annulation retour branchee sur `/api/factures/{id}/retours/{retourId}/annulation`.
   - Export PDF facture branche sur `/api/export/factures/{id}/receipt` avec QR active.
   - Template backend A4 achat/vente unifie: header conditionnel, lignes strictes, QR JSON, cachet numerique et totaux HT/TVA/TTC.
   - Journal factures branche sur la pagination backend `/api/factures?page=&pageSize=`.
   - Rappels UI explicites: stock, fiscalite, paiement et audit restent sources backend.
   - Differenciation metier par role:
     - Admin: supervision complete achat/vente/retour/PDF/audit.
     - Agent: achat fournisseur, vente et retour avec execution terrain.
     - Caissier: vente, encaissement, recu et retour uniquement.
   - Route achat fournisseur protegee pour Admin/Agent; le Caissier reste oriente caisse.

4. Stock
   - Mouvement produit standalone.
   - Emplacements avec contenu produit.
   - Historique mouvements pagine.
   - Liaisons achat -> vente -> mouvement.

   Etat courant:
   - Page stock alignee avec le design system SMP.
   - Styles lourds stock extraits dans `src/styles.css` avec prefixage `app-stock-dashboard-page` / `app-product-movement-page` pour garder les budgets Angular propres.
   - Actions metier: initialisation, entree, sortie et transfert.
   - Actions metier stock presentees en cartes operationnelles compactes: code court, couleur, description, CTA et etat actif lisible.
   - Actions stock typent maintenant le workflow mouvement via query params.
   - Dashboard branche sur `/api/admin/stock/locations/active`.
   - Audit mouvements branche sur `/api/produits/stock-movements/recent`.
   - Page standalone mouvement produit branchee sur `/api/produits/{id}/stock` et `/api/produits/{id}/stock-movements`.
   - Page mouvement produit lit le contexte operation/emplacement depuis la navigation et propose des boutons d'operation explicites.
   - Page mouvement produit reprend la meme grammaire visuelle que les workflows facture: choix d'operation en cartes business, pas en formulaire technique.
   - Page mouvement produit utilise `product-business-search`: selection par nom/SKU/code-barres sans saisie d'ID technique.
   - Page mouvement produit affiche le produit selectionne avec miniature via `ProductImageService`, fallback initiales et contexte stock clair.
   - Page mouvement produit conserve `styles: []`; sa grammaire visuelle est maintenue par les styles stock globaux prefixes.
   - Page mouvement produit reutilise `app-numeric-pad` pour la saisie tactile des quantites.
   - Page mouvement produit densifiee avec lecture analytique:
     - total entrees/achats,
     - total sorties/ventes,
     - transferts,
     - factures liees,
     - emplacements impactes,
     - liens directs vers factures achat/vente quand la reference existe.
   - Page mouvement produit conserve le contexte drill-down:
     - filtre periode,
     - filtre source achat/vente/transfert/facture/manuel,
     - query params persistants,
     - `source/dateFrom/dateTo` transmis au backend pagine `/api/produits/{id}/stock-movements`.
   - Page standalone detail emplacement branchee sur `/api/admin/stock/locations/{code}/products`.
   - Detail emplacement affiche les produits avec miniature, nom, SKU/code-barres, quantite et action mouvement pour faciliter la reprise produit par l'admin.
   - Audit detail emplacement branche sur `/api/admin/stock/locations/{code}/movements`.
   - Detail emplacement pre-remplit le mouvement stock avec l'emplacement courant.
   - Detail emplacement densifie avec lecture achat/vente/stock:
     - valeur achat estimee depuis references achat,
     - valeur vente estimee depuis references vente,
     - potentiel marge,
     - references manquantes,
     - produits dominants,
     - flux facture lies aux mouvements charges.
   - Detail emplacement conserve le contexte drill-down:
     - filtre periode,
     - filtre source achat/vente/transfert/facture/manuel,
     - liens mouvement stock qui transmettent location/period/source,
     - `source/dateFrom/dateTo` transmis au backend pagine `/api/admin/stock/locations/{code}/movements`.
   - Page standalone Admin `/app/stock/locations/new` ajoutee pour creer un emplacement configure via le backend.
   - Page standalone Admin `/app/stock/locations/:locationCode/config` ajoutee pour lire/modifier le cycle de vie d'un emplacement:
     - diagnostic stock/mouvements/configuration,
     - actions contextuelles entree/sortie/transfert,
     - archivage securise si aucun stock ni mouvement,
     - rappel que le libelle est derive du code backend.
   - Differenciation stock par role:
     - Admin: initialisation, entree, sortie, transfert, audit et liaison facture.
     - Agent: entree, sortie et transfert terrain par emplacement exact.
     - Caissier: acces stock retire du routing principal et redirige vers dashboard.

5. Settings
   - Serveur local.
   - Pack et modules.
   - Theme.
   - Sections POS/utilisateur/systeme.

   Etat courant:
   - Page settings alignee avec le design system SMP.
   - Edition locale IP/port/HTTPS disponible.
   - Modules et sections operationnelles presentes visuellement.
   - Roles disponibles affiches selon pack: Standard = Admin + Agent, Premium = Admin + Agent + Caissier.
   - Regle metier pack clarifiee: en Standard, l'encaissement Agent repose sur une session journaliere; en Premium, la caisse POS ajoute registre, approbation et audit avance.
   - Les modules visibles passent par `PackAccessService` pour eviter les incoherences Standard/Premium.

6. Utilisateurs
   - Gestion admin selon pack.
   - Standard: creation agents uniquement.
   - Premium: creation agents et caissiers, avec affectation caisse.

   Etat courant:
   - Page standalone `/app/users` ajoutee et reservee au role Admin.
   - Repository utilisateurs branche sur `/api/admin/users`.
   - Creation utilisateur guidee par pack: Agent en Standard, Agent/Caissier en Premium.
   - Affectation caisse Premium branchee via `PUT /api/admin/pos/cash-registers/{identifier}` apres creation caissier.
   - Annuaire utilisateurs avec filtres recherche/role/statut et activation/desactivation.
   - Statuts utilisateur clarifies:
     - `active`: acces autorise,
     - `suspended`: suspension administrative temporaire,
     - `disabled`: compte desactive.
   - Suspension Agent branchee backend: bloque le login, ferme la lecture session active et marque la journee `SUSPENDED` dans l'audit Session Agent.
   - Page detail/edition `/app/users/:userId` ajoutee.
   - Detail utilisateur affiche identite, edition controlee, caisse affectee, sessions POS liees et activite audit recente.
   - Detail utilisateur enrichi avec une lecture metier:
     - sessions ouvertes/en attente,
     - ecart caisse cumule,
     - actions audit confirmees,
     - alertes audit a verifier.
   - Activite utilisateur branchee sur `/api/audits?userId=`.
   - Sessions utilisateur branchees sur `/api/admin/pos/cash-sessions?agentId=`.
   - Reset mot de passe extrait en action contextuelle dediee via `PUT /api/admin/users/{id}`.
   - Export audit utilisateur PDF/Excel branche sur `/api/export/audits`.
   - Transfert caisse entre caissiers ajoute, bloque si la caisse a une session `OPEN` ou `PENDING_APPROVAL`.

7. Sessions Agents
   - Session journaliere comme unite de tracabilite Standard.
   - Suivi admin des journees agents.
   - Detail session: factures, paiements, retours, transferts et journal chronologique.
   - Filtres periode, agent, cycle technique et presence.
   - Regle metier presence:
     - 07:30: le backend prepare les sessions attendues des agents actifs,
     - connexion agent: la journee devient `PRESENT` et la session technique passe `OPEN`,
     - aucune connexion: la journee reste `ABSENT`,
     - 17:30: les sessions ouvertes sont auto-cloturees,
     - `SUSPENDED` est uniquement une decision administrative, jamais un statut automatique.

   Etat courant:
   - Backend enrichi avec compteurs operationnels:
     - factures,
     - paiements,
     - retours,
     - transferts stock,
     - montant vendu,
     - montant encaisse,
     - reste a encaisser,
     - duree et bornes d'activite.
   - Journal evenementiel `agent_daily_session_events` ajoute pour ouverture, cloture, vente, paiement, retour et transfert stock.
   - Endpoints Admin ajoutes:
     - `GET /api/admin/daily-sessions` avec `period`, `agentId`, `status`, `presenceStatus`, `dateFrom`, `dateTo`, `page`, `size`,
     - `GET /api/admin/daily-sessions/{sessionId}`,
     - `GET /api/admin/daily-sessions/{sessionId}/activity`.
   - Backend:
     - `AgentDailySessionScheduler` prepare les journees a 07:30 et cloture a 17:30.
     - `presenceStatus` separe la lecture metier `PRESENT/ABSENT/SUSPENDED/DISABLED` du cycle technique `OPEN/CLOSED`.
     - `autoClosed` permet d'identifier les sessions fermees automatiquement.
   - Page Admin `/app/agent-sessions` ajoutee: tableau sessions agents, KPI, filtres et pagination.
   - Page Admin `/app/agent-sessions/:sessionId` ajoutee: general, presence, factures, paiements, retours et chronologie.
   - Dashboard Admin expose les KPI presence du jour: presents, absents, suspendus, sessions ouvertes et auto-cloturees.
   - Navigation Admin ajoutee hors module Premium, car le suivi Agent existe aussi en Standard.
   - Les transferts stock Agent alimentent maintenant la session journaliere.

8. POS Management
   - CashRegister CRUD.
   - CashSession audit.
   - CashApproval admin.
   - PosDeviceConfig par caisse/agent.

   Etat courant:
   - Shell POS management aligne avec le design system SMP.
   - Creation caisse standalone disponible.
   - Detail caisse standalone disponible avec configuration POS par caisse.
   - Audit sessions standalone disponible avec filtres statut, agent, caisse et dates.
   - Repository POS branche sur `/api/admin/pos/cash-registers`.
   - Configuration par caisse branchee sur `/api/admin/pos/cash-registers/{identifier}/config`.
   - Audit sessions branche sur `/api/admin/pos/cash-sessions`.
   - Approbation/refus ouverture branche sur `/api/admin/pos/cash-sessions/{identifier}/approve|reject`.
   - Session journaliere Agent ajoutee sur `/app/daily-session` pour le pack Standard: ouverture, activite du jour, encaissements et cloture simple.
   - Politique paiement alignee backend/frontend: les paiements especes exigent une session journaliere ouverte pour Agent, ou une session caisse ouverte quand le workflow POS Premium l'impose.

## Phase 3 - UX production-ready

- Skeleton loaders.
- Empty states metier.
- Tables paginees.
- Actions contextuelles compactes.
- Notifications metier precises.
- Differenciation visuelle Admin/Agent.
- Accessibilite clavier et desktop.

Etat courant:
- Phase 3 demarree sur POS Management.
- Page principale POS Management densifiee pour usage admin: filtres caisses/sessions, tableaux compacts, pagination, badges statut et actions contextuelles reduites.
- Page audit sessions densifiee: KPI ecart, filtres profonds, table compacte, mouvements par session et prefiltrage par query params.
- Page detail caisse densifiee: identite, session active, regle d'ouverture, actions admin et configuration peripherique mieux separees.
- Page creation caisse densifiee: KPI de contexte, formulaire compact, apercu terminal et regle d'approbation lisible.
- Configuration POS par caisse densifiee: groupes impression, scan/caisse, toggles compacts et sauvegarde contextualisee.
- Module produits densifie: catalogue compact, recherche sticky, actions produit rapides, panneaux pricing/stock/location homogÃ¨nes.
- Module factures professionnalise: lignes facture comme centre UX, paiement lateral, journal dedie et achat/vente en largeur desktop.
- Correction UX scroll factures: composer lignes et bouton `Nouvelle ligne` sortis du sticky pour rester dans une page normale et lisible.
- Correction largeur shell/factures: contenu ERP full-width, factures sidebar-aware et lignes flexibles pour supprimer le vide lateral droit.
- Correction exploitation espace facture: suppression du breakpoint trop agressif sidebar ouverte, panneau encaissement/document conserve a droite sur desktop.
- Correction compaction facture: ajout d'une bande operationnelle dans achat/vente et augmentation des espacements/champs/lignes pour clarifier le traitement metier.
- Correction grille lignes facture: suppression du scroll horizontal metier, colonnes principales reduites et details unite/emplacement integres dans la cellule produit.
- Correction routing produits: bouton Nouveau produit branche sur page standalone `/app/products/create`.
- Correction contrat produits: repository aligne sur `/api/produits` et `/api/produits/search?q=` au lieu de l'ancien endpoint legacy `search-agent`.
- Correction scroll shell/catalogue: contenu desktop laisse le document scroller naturellement, sans piege de panneau interne.
- Page mouvement produit densifiee: KPI operation/quantite/historique et formulaire stock plus compact.
- Differenciation visuelle Admin/Agent renforcee dans le shell via accent role dans navbar/sidebar.
- Differenciation Admin/Agent/Caissier etendue: persona centralisee, navigation par role, PageHeader role-aware et dashboard Caissier separe de la logique admin.
- Pages metier factures/stock adaptees au role: achat masque pour Caissier, stock reserve Admin/Agent, contenus et libelles ajustes.
- La lecture reste branchee sur les endpoints backend Phase 2 existants sans changement de contrat.
- Dashboard enrichi: contexte role, widgets metier, distribution factures et tendance CA.
- Dashboard Agent simplifie: il ne presente plus les statistiques globales societe et lit en priorite la session journaliere active.
- Dashboard Admin garde la lecture globale, avec supervision POS seulement quand le pack Premium est actif.
- Navbar/sidebar contextualisees: etat session, role actif, ventes du jour et encaissements viennent du contexte metier charge au demarrage du shell.
- Module Sessions Agents ajoute pour l'admin: suivi des journees de travail, detail operationnel et audit chronologique.
- Recherche produits enrichie: debounce, scanner keyboard-wedge, code-barres et selection intelligente sans exposer les IDs.
- Workflows factures/stock renforces: journal facture plus significatif, actions stock typÃ©es, pre-remplissage operation/emplacement et liens facture depuis mouvements.
- Composant metier `product-business-search` reutilise dans vente et mouvement stock pour unifier autocomplete, scan et feedback.
- Composant UI `app-numeric-pad` ajoute pour standardiser la saisie tactile POS des montants.
- Retour facture reutilise `app-numeric-pad` pour les quantites partielles.
- Mouvement produit reutilise `app-numeric-pad` pour les quantites entree/sortie/transfert.
- Acces pack centralise: `PackAccessService`, normalisation locale des modules et guard module aligne avec Standard/Premium.
- Settings expose clairement les roles autorises par pack pour preparer la gestion utilisateurs.
- Gestion utilisateurs standalone ajoutee: creation Agent en Standard, Agent/Caissier en Premium, affectation caisse Premium.
- Detail utilisateur standalone ajoute avec edition, caisse affectee, sessions POS et audit recent.
- Actions utilisateur fines ajoutees: reset password dedie, export audit, transfert caisse entre caissiers avec controle session active.
- Dashboard Phase 3 enrichi: panneau supervision POS Premium, journal decisionnel admin et notifications plus precises pour approbation/refus caisse.
- Detail utilisateur Phase 3 enrichi: KPI audit/session plus visuels et resume de sante utilisateur.
- Notifications metier affinees pour actions utilisateurs, statut utilisateur et export audit.
- Dashboard Phase 3 enrichi avec une carte `Decision du jour`:
  - priorites caisse POS pour Admin Premium,
  - factures en attente,
  - produit moteur,
  - stock a verifier ou initialiser,
  - liens directs vers les workflows standalone concernes.
- Stock Phase 3 enrichi:
  - decisions entrepots sur le dashboard stock,
  - actions contextuelles contenu/configuration/mouvement par emplacement,
  - creation/modification emplacement en page standalone Admin,
  - notifications metier pour synchronisation emplacement stock.
- Stock Phase 3 analytique:
  - mouvement produit affiche les flux achat/vente/transfert et factures liees,
  - detail emplacement affiche valorisation achat/vente, potentiel marge et produits dominants,
  - liens facture achat/vente depuis les mouvements lorsque la reference backend existe.
- Produit Phase 3 drill-down:
  - fiche produit reliee aux mouvements stock recents,
  - lecture emplacements/factures directement dans le detail produit,
  - lien direct vers historique complet mouvement produit.
- Factures Phase 3 decisionnelles:
  - journal facture affiche volume visible, reste a payer, stock impacte et retours actifs,
  - chaque ligne facture du journal expose paye/reste, flux IN/OUT et actions detail/retour,
  - retour facture affiche impact stock, lignes encore retournables, quantite deja retournee et avoirs actifs.
- Dashboard Phase 3 drill-down:
  - cartes stock cliquables vers detail emplacement ou dashboard stock,
  - cartes factures cliquables vers journal decisionnel avec filtre local,
  - produits significatifs avec actions detail produit et mouvements stock,
  - styles drill-down extraits dans `styles.css` pour garder le budget CSS dashboard sous controle.
   - Drill-down Phase 3 contexte persistant:
     - `invoice-history`, `product-movement` et `stock-location-detail` lisent et ecrivent `period` / `source` dans l'URL,
     - les cartes dashboard transmettent le contexte vers les pages profondes,
     - les calculs visibles se basent sur la page backend chargee et les filtres locaux actifs.
   - Filtres contexte extraits dans `app-business-context-filter` pour unifier la lecture periode/source entre journal facture, mouvement produit et detail emplacement.
   - Ces filtres sont maintenant connectes aux endpoints backend pagines quand ils exposent `source`, `dateFrom` et `dateTo`.
   - Catalogue produits Phase 3 corrige:
     - recherche produit sticky pendant le scroll,
     - pagination visible,
     - conservation de la recherche scanner/manuelle sans exposer d'ID technique.
   - Smart Inventory Lines: unite metier, emplacement enrichi par les emplacements actifs backend, navigateur emplacement avec recherche/scroll, stock disponible par emplacement, conversion metier et blocage preventif stock insuffisant en vente.
   - Smart Inventory Lines UX: la ligne devient une grille ERP compacte; emplacement et unite sont des colonnes visibles, tandis que les informations secondaires sont reduites pour eviter la hauteur excessive.
   - `InvoiceInventoryLineService` devient le moteur partage vente/achat pour eviter la duplication: chargement emplacements actifs, hydratation stock produit, libelles emplacement et controle `Stock First`.

## Phase 4 - Electron production

- Icone SMP.
- Signature Windows.
- NSIS setup professionnel.
- Verification auto du backend local.
  - `BackendHealthService` teste `/setup/status` et expose etat, message, URL API et latence.
  - Setup wizard bloque la progression pack/comptes si le serveur local est indisponible.
  - Settings propose un diagnostic backend local avec toast global et lecture KPI.
- Mode offline/local-first pour configuration.

## Regles de stabilisation

Apres chaque lot:

1. `npm run build`
2. `npm test -- --watch=false --browsers=ChromeHeadless`
3. Verification routes lazy loaded.
4. Verification dark/light mode.
5. Nettoyage imports morts.
6. Pas de logique fiscale/stock persistante dans l'UI.















