# SMP Design System

## Vision officielle

SMP est une application desktop metier premium, on-premise, orientee ERP/POS. L'interface doit evoquer un logiciel installe professionnel, pas un dashboard web generique.

Mots cles:

- lisibilite
- rapidite
- stabilite
- hierarchie metier
- desktop-first
- business standalone experience

## Theme

Mode principal: Light Mode First.

Raison:

- lecture ERP plus confortable
- tableaux plus lisibles
- meilleure productivite quotidienne

Dark mode est supporte, mais secondaire et harmonise.

## Palette officielle

- Fond: `#F8FAFC` / `#F3F4F6`
- Surface: `#FFFFFF`
- Primaire SMP: `#1D4ED8`
- Primaire profond: `#1E3A8A`
- Succes/croissance: `#10B981`
- Texte principal: `#1F2937`
- Texte secondaire: `#6B7280`

Les tokens sont dans `src/styles.css`.

## Typographie

Police prioritaire: Inter.
Fallbacks: Segoe UI, Roboto, sans-serif.

Regles:

- Bold: KPI, montants, statistiques.
- Semibold: titres, menus, cartes.
- Regular: labels, descriptions, tableaux.

## Layout officiel

Structure ERP:

```text
Sidebar gauche + Navbar superieure + Contenu principal
```

La sidebar est compacte, collapsible, et ne doit jamais ecraser le contenu.

La navbar indique:

- page courante
- role actif
- session caisse
- ventes jour
- encaissements
- profil
- notifications

## Composants partages

- `PageHeaderComponent`: header standard de page.
- `KpiCardComponent`: KPI avec valeur, tendance et couleur.
- `EmptyStateComponent`: etat vide metier.
- `SkeletonListComponent`: chargement rapide discret.
- `ToastComponent`: notifications globales.

Chaque nouvelle page doit utiliser `PageHeaderComponent` sauf exception justifiee.

## Dashboard decisionnel

Le dashboard SMP doit rester operationnel et non decoratif.

Regles:

- Les KPI doivent etre suivis d'une lecture actionnable.
- Une zone `Decision du jour` transforme les chiffres backend en priorites metier.
- Chaque priorite doit pointer vers un workflow standalone: factures, stock, produit, POS ou utilisateur.
- Les charts et listes analytiques ne doivent pas rester decoratifs:
  - top produits ouvre detail produit et mouvements stock,
  - stock ouvre detail emplacement quand l'emplacement est resolu,
  - factures ouvre le journal decisionnel avec un `focus` lisible.
- Tout drill-down analytique doit conserver son contexte dans l'URL:
  - `period` pour la periode,
  - `source` pour la nature metier,
  - `focus` pour le journal facture si necessaire.
- Les pages profondes doivent afficher les filtres contexte en haut de page et recalculer leurs KPI visibles selon ces filtres locaux.
- Les filtres `period` / `source` doivent utiliser le composant partage `app-business-context-filter`; ne pas recreer des selects locaux dans chaque page facture/stock.
- Quand les endpoints backend exposent `source`, `dateFrom` et `dateTo`, les pages profondes doivent transmettre ces filtres au backend avant de recalculer leur lecture locale.
- Admin Premium voit les priorites caisse et approbation POS.
- Agent voit surtout facture, stock disponible et execution terrain.
- Admin voit aussi le suivi des Sessions Agents comme audit operationnel Standard/Premium:
  - chaque session represente une journee de travail,
  - les filtres obligatoires sont periode, agent et statut,
  - les details affichent general, factures, paiements, retours et journal chronologique.
- Les parcours de caisse, reçus et retours sont portés par le rôle Agent; le POS tactile reste une capacité Premium, sans rôle utilisateur distinct.
- Les cards decisionnelles utilisent les tokens globaux et ne doivent pas ajouter de CSS isole dans le composant si le budget Angular est menace.

## Workflow facture ERP/POS

Les pages facture doivent exploiter la largeur desktop/tablette. Les lignes facture sont le coeur visuel du workflow.

Regles:

- Vente: lignes produit au centre, recherche/scan visible, ajout manuel inline, encaissement lateral.
- Achat: lignes achat au centre, document fournisseur/OCR/validation en panneau lateral.
- Les pages achat/vente doivent utiliser le pattern `invoice-workspace` global.
- La recherche produit des lignes doit rester dans le flux normal de la page: pas de composer sticky qui cache les lignes pendant le scroll.
- Le bouton manuel d'ajout doit etre unique: `+ Ajouter un article`, place apres la derniere ligne. Ne pas le dupliquer dans le header, le composer ou un overlay.
- Les lignes facture doivent rester lisibles comme une grille ERP compacte avec colonnes alignees.
- Les panels lateraux facture doivent etre clampes et ne doivent jamais compresser la zone lignes.
- Le shell facture ne doit pas dupliquer les actions deja presentes dans les cartes workflow.
- Le workspace facture doit etre sidebar-aware: contenu aligne a gauche dans le shell ERP, largeur a 100%, pas de centrage qui cree un vide lateral.
- Le host Angular des pages facture doit se comporter en bloc pleine largeur (`display:block; width:100%`) pour eviter tout effet de shrink-to-fit dans le shell ERP.
- Les routes enfants facture doivent etre rendues dans une scene pleine largeur (`route-stage`) qui span toute la grille du shell facture; un `router-outlet` ne doit jamais etre injecte dans une colonne metier de 360px.
- Les tables de lignes doivent utiliser des colonnes flexibles et rester sans scroll horizontal pour le travail desktop courant; si l'ecran devient vraiment trop etroit, la page bascule en layout compact plutot que d'imposer un scroll metier.
- La colonne droite facture doit rester exploitee sur desktop pour encaissement/document/OCR; ne basculer en une colonne que quand la largeur utile devient vraiment insuffisante.
- Les boutons metier facture doivent etre clairement visibles: hauteur minimale, alignement centre, action primaire plus marquee que les actions secondaires.
- La zone de traitement facture doit etre plus respirante que les KPI: bande workflow interne, lignes hautes, champs confortables et panneaux lateraux lisibles.
- Les etapes operationnelles dans le corps facture doivent expliquer le geste metier: scanner/lier, controler la ligne, encaisser ou valider le stock.
- Les lignes facture ne doivent jamais imposer un scroll horizontal pour le travail courant: Produit, Emplacement, Qte, Unite, Prix et Action restent alignes comme une grille.
- Les colonnes prioritaires sont Produit, Emplacement, Qte, Unite et Prix. TVA et total ligne restent dans les syntheses, pas dans la ligne compacte.
- Les colonnes de ligne facture doivent garder une largeur coherente entre entete et ligne; l'oeil doit lire la grille comme Excel/ERP.
- Une ligne saisie manuellement doit etre identifiable comme `Saisie libre`, avec un champ designation confortable et un style legerement distinct.
- Depuis une ligne libre, l'utilisateur doit pouvoir rechercher et lier un produit catalogue sans remonter au composer global.
- La liaison inline ne doit jamais demander d'ID technique: elle affiche designation et reference metier, puis remplit produit, prix et unite.
- Le ratio desktop facture privilegie toujours la zone lignes; la colonne laterale encaissement/document reste secondaire et ne doit jamais recompacteer le coeur metier.
- Le clavier suit le flux metier: produit -> quantite -> prix -> encaissement/validation.
- Les workflows vente/achat doivent proposer un Smart Sticky Action Dock pour garder la validation finale accessible sans masquer les lignes.
- Les workflows vente/achat evoluent vers des Business Items dedies: Smart Cart Items pour la vente et Smart Stock Intake Items pour l'achat. Ces items remplacent progressivement la table CRUD classique sans changer le contrat backend.
- Les Business Items doivent afficher uniquement l'essentiel au premier niveau: produit, emplacement, quantite, unite, prix/cout et action. Aucun panneau stock multi-niveaux ne doit augmenter la hauteur par defaut.
- La ligne facture doit rester compacte: hauteur reduite, champs alignes, action suppression lisible et aucun empilement vertical inutile.
- La quantite est une colonne prioritaire: le stepper `- / input / +` doit etre plus lisible que le prix, aligne sur une seule ligne et assez large pour une saisie tactile/souris confortable.
- Les lignes facture sont des Smart Inventory Lines:
  - afficher unite metier et emplacement dans la ligne,
  - charger le stock disponible par emplacement apres selection produit,
  - enrichir les codes localisation avec `/api/admin/stock/locations/active` quand disponible,
  - afficher les quantites disponibles dans le select emplacement,
  - proposer un navigateur emplacement avec recherche rapide et scroll local quand plusieurs emplacements existent,
  - afficher une lecture entrepot/magasin/domicile et conversion metier quand le backend fournit le conditionnement,
  - bloquer preventivement la vente si le stock localise est insuffisant,
  - laisser le backend comme validation finale obligatoire.
- La ligne Smart Inventory doit rester une grille de saisie: emplacement et unite sont des colonnes visibles, le stock disponible apparait comme indicateur compact, et les informations secondaires ne doivent pas casser la hauteur de ligne.
- La logique Smart Inventory Lines ne doit pas etre dupliquee dans les pages vente/achat: utiliser le moteur partage `InvoiceInventoryLineService` pour charger emplacements, hydrater stock produit, resoudre les libelles et appliquer le controle `Stock First`.
- Le workflow retour et les pages detail facture doivent garder les actions critiques visibles via un dock metier: retour, PDF A4, recu, validation ou reinitialisation selon contexte.
- Le workflow Impression est une page business dediee, pas un simple bouton: selection facture, apercu A4, lecture des lignes/totaux, puis export PDF backend.
- Les pages detail facture peuvent proposer un raccourci PDF direct, mais doivent aussi orienter l'utilisateur vers l'espace Apercu impression pour relire le document avant export.
- Achat backend: creer brouillon en attente, uploader le document, afficher le score OCR, puis valider l'entree stock.
- Detail achat Admin: page standalone de relecture apres validation avec document, score OCR, lignes, emplacements, totaux et impact stock.
- Detail achat doit afficher une timeline de validation: document fournisseur, controle OCR score-only, totaux backend, impact stock `IN`.
- Les documents proteges doivent etre ouverts via service/repository `HttpClient` et Blob, pas via lien direct non authentifie.
- Les lignes achat doivent pointer vers les produits lies quand la liaison existe.
- L'impact stock achat doit etre lisible par emplacement.
- Detail vente: page standalone de relecture avec lignes sorties, paiements, retours actifs, recu et impact stock `OUT`.
- Paiement: modes affiches en cartes larges.
- Pave numerique: visible uniquement pour `ESPECES`.
- Ticket restaurant Tunisie: valeurs fixes 6, 7, 8, 10 et 20 DT, quantite, identifiants optionnels.
- Journal facture: page dediee, jamais melangee avec le traitement actif.
- Le shell facture expose des boutons metier directs et visuellement actionnables: Vente, Achat, Retour, Impression et Historique.
- Le journal facture doit rester decisionnel et filtrable par classification metier: ventes, achats, retours, paiements, brouillons et annulations.
- Le journal facture doit rester decisionnel:
  - afficher volume visible, reste a payer, stock impacte et retours actifs,
  - distinguer clairement flux `IN` achat et `OUT` vente,
  - proposer actions compactes vers detail facture et retour sans exposer d'ID technique.
- Le workflow retour facture doit afficher avant validation:
  - impact stock attendu (`Retour client -> IN`, `Retour fournisseur -> OUT`),
  - lignes encore retournables,
  - quantite deja retournee par ligne,
  - montant retours/avoirs actifs.
- Une ligne facture totalement retournee doit etre visuellement bloquee cote UI, tout en laissant le backend rester source finale de validation.
- Le journal facture accepte un contexte persistant `focus` / `period` / `source`, venant du dashboard ou d'une navigation directe.

## Produits, categories et images

Les produits doivent rester lisibles comme un catalogue metier, pas comme une table technique.

Regles:

- Les categories sont gerees dans une page standalone Admin dediee.
- La creation produit doit afficher un select categorie lisible, jamais un champ ID brut.
- Les produits classes par categorie doivent etre consultables depuis la page categorie avec pagination.
- Le reclassement produit doit se faire par recherche/scan metier, jamais par saisie d'ID produit.
- Les images produit passent par un service unique `ProductImageService`.
- Les composants ne doivent pas reconstruire eux-memes les URLs image.
- Les miniatures doivent etre chargees via `HttpClient` pour conserver le JWT, puis cachees cote UI.
- Les ecrans stock peuvent recuperer une miniature par `productId` via `ProductImageService.thumbnailByProductId$`; ne pas reconstruire d'URL image dans les pages stock.
- Les actions image doivent passer par le meme service: `list`, `upload`, `delete`. Ajouter/modifier/supprimer une photo ne doit pas utiliser un endpoint ou une logique locale differente.
- Le composant `app-product-image-manager` est le point UI unique pour creation, detail et edition produit: staging avant creation, upload apres creation, listing/suppression apres persistance.
- En absence d'image, afficher des initiales propres et stables.
- Les listes catalogue doivent etre paginees et garder la recherche visible pendant le scroll; une page produits sans pagination ou avec recherche qui disparait n'est pas acceptable en usage ERP.
- Le catalogue produits reste un espace de recherche et selection rapide; les blocs lourds de configuration tarification/stock/emplacements appartiennent a la fiche detail produit.
- La fiche produit standalone peut etre editable, mais toujours par blocs metier:
  - identite/categorie,
  - tarification,
  - stock/mouvements,
  - emplacements.
- La fiche produit doit aussi proposer une zone de tracabilite quand les mouvements sont disponibles:
  - entrees/achats,
  - sorties/ventes,
  - transferts,
  - factures liees,
  - emplacements impactes.
- Les liens facture depuis la fiche produit utilisent l'ID technique uniquement en route interne; l'UI affiche numero/reference metier.
- Ne jamais revenir a un formulaire produit monolithique qui melange stock, pricing, categorie et mouvements.
- Les quantites stock doivent rester dans des workflows explicites de mouvement, pas dans la fiche identite produit.

## Stock et emplacements

Le stock est un workflow auditable, pas un champ modifiable dans une fiche produit.

Regles:

- Les emplacements doivent etre geres via pages standalone: creation, configuration, detail contenu et mouvements.
- Le dashboard stock doit afficher une lecture decisionnelle: emplacements non configures, emplacements archivable, zones avec stock.
- Chaque emplacement doit proposer des actions contextuelles rapides: contenu, configurer, mouvement.
- La creation emplacement utilise le contrat backend `type`: Entrepot, Magasin ou Domicile.
- La modification d'un emplacement ne doit pas inventer de libelle libre si le backend ne le persiste pas.
- L'archivage est une action Admin controlee: emplacement configure, pas `ENTREPOT_A`, aucun stock et aucun mouvement.
- Les mouvements restent la seule maniere de modifier les quantites.
- Les actions stock principales doivent etre des cartes metier visibles, pas des selects techniques:
  - Initialiser,
  - Entree,
  - Sortie,
  - Transfert.
- Chaque carte action stock affiche un code court, une couleur metier, une description et un etat actif clair.
- Les pages stock profondes doivent afficher une lecture analytique au-dessus des tableaux:
  - entree/achat,
  - sortie/vente,
  - transfert,
  - factures liees,
  - valeur achat/vente estimee quand les references prix existent.
- Les liens facture depuis le stock doivent ouvrir le detail achat ou vente selon `factureType` / origine disponible.
- Le contenu emplacement doit permettre de reconnaitre le produit visuellement: miniature si disponible, initiales sinon, puis nom/SKU/quantite/action mouvement.
- Les styles stock volumineux doivent etre centralises dans `src/styles.css` avec prefixage par composant (`app-stock-dashboard-page`, `app-product-movement-page`) plutot que rester dans `styles` inline quand ils menacent les budgets Angular.
- Les valeurs analytiques calculees cote UI restent indicatives; la source persistante reste le backend.
- Les pages `product-movement` et `stock-location-detail` doivent conserver `period` et `source` dans les query params pour rendre les audits partageables.
- Ces pages doivent envoyer `source`, `dateFrom` et `dateTo` aux endpoints backend pagines des que le contrat le supporte, afin que pagination et KPI restent coherents.

## Role UX

Admin:

- analytique
- monitoring
- gestion globale
- accent bleu
- navigation complete: dashboard, produits, factures, stock, utilisateurs, configuration et POS Premium si actif

Agent:

- workflow rapide
- facturation
- stock
- session journaliere comme ancrage de travail et encaissement Standard
- accent vert
- navigation execution: produits, factures et stock, sans fonctions d'administration lourdes

Le role actif doit etre visible dans:

- sidebar
- navbar
- PageHeader
- cards metier
- actions principales

Les tokens globaux `--smp-role-accent`, `--smp-role-soft`, `--smp-role-border` et `--smp-role-gradient` portent cette differenciation.

## Sessions Agents

La Session Agent est une experience metier d'audit, pas un simple etat de connexion.

Regles:

- Une session represente une journee de travail complete.
- En Standard, elle est le mecanisme principal de suivi des ventes, paiements et activite.
- En Premium, elle coexiste avec la Session Caisse pour comparer activite utilisateur et mouvements cash.
- L'admin doit disposer d'une page de suivi dediee avec tableau pagine, filtres periode/agent/cycle/presence et actions detail.
- L'absence n'est jamais une suspension:
  - `PRESENT`: connexion detectee,
  - `ABSENT`: aucune connexion durant la journee,
  - `SUSPENDED`: verrouillage administratif explicite,
  - `DISABLED`: compte inactif.
- La journee operationnelle est standardisee:
  - 07:30 preparation automatique des sessions attendues,
  - connexion agent -> presence active,
  - 17:30 auto-close des sessions oubliees,
  - absence marquee dans le reporting si aucune connexion n'a eu lieu.
- Le detail session doit rester actionnable:
  - informations generales,
  - factures creees,
  - paiements effectues,
  - retours traites,
  - journal chronologique.
- Les montants visibles doivent distinguer vendu, encaisse et reste a encaisser.
- Les transferts stock Agent doivent etre inclus comme activite operationnelle.
- Les KPI admin doivent afficher presents, absents, suspendus, sessions ouvertes et auto-cloturees.
- L'UI ne doit jamais afficher une session comme une simple ligne technique: toujours montrer agent, date, debut/fin, compteurs et statut.

## Notifications

Les notifications sont globales, non bloquantes, max 1.5 seconde.

`notificationInterceptor` notifie automatiquement:

- POST
- PUT
- PATCH
- DELETE

## Regles UI finales

Toute nouvelle page doit respecter:

1. Clarte metier.
2. Lisibilite desktop.
3. Action principale visible.
4. Pas de surcharge widget.
5. Empty states explicites.
6. Loading skeleton si appel reseau.
7. Dark mode coherent.
8. Aucun style isole incoherent avec les tokens SMP.
9. Les pages Setup/Settings doivent afficher le diagnostic backend local en statut metier clair: en ligne, hors ligne, URL API et latence. Eviter les erreurs techniques brutes quand le serveur on-premise est indisponible.

## Regle d'avancement

Avant de creer ou modifier une page:

1. Verifier la position du lot dans `docs/frontend-roadmap.md`.
2. Appliquer cette grammaire UI sans exception gratuite.
3. Lancer `npm run build`.
4. Reporter le resultat dans `../BUILD_STATUS.md` si le lot est significatif.










