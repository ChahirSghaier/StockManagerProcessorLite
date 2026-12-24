# S20.4-A — Sales Invoice UX & Interaction Audit

**Projet :** SMP Lite  
**Date :** 2026-09-10  
**Mode :** audit-first, read-only  
**Modification de code :** aucune

## 1. Périmètre et clarification de route

Deux écrans proches existent et ne doivent pas être confondus :

| URL | Route réelle | Rôle |
|---|---|---|
| `/app/invoices/sale?invoiceId=...` | `sale` | Page de vente interactive ; le query param charge un brouillon via `InvoiceFacade.loadDraft(invoiceId)`. |
| `/app/invoices/sale/:invoiceId` | `sale/:invoiceId` | Page de détail read-only `SalesInvoiceDetailPage`. |

La demande mentionne `#/app/invoices/sale?invoiceId=...` et les symptômes de ligne déverrouillée/interaction. Le présent audit couvre donc prioritairement la page interactive `sales-invoice.page.ts`, la chaîne `InvoiceLineGridComponent → InvoiceLineRowComponent → InvoiceBusinessItemComponent`, ainsi que le détail read-only pour vérifier qu’il n’existe pas de confusion de représentation.

Les fichiers attendus `.html` et `.scss` n’existent pas pour ces écrans : les templates et styles sont inline dans les composants TypeScript.

## 2. Sources inspectées

| Fichier | Rôle |
|---|---|
| `MyStocky/src/app/features/invoices/invoices.routes.ts` | Routes `sale` et `sale/:invoiceId`. |
| `MyStocky/src/app/features/invoices/pages/sales-invoice.page.ts` | Orchestration de la vente, façade, focus, layout, breakpoints. |
| `MyStocky/src/app/shared/ui/invoice-lines/invoice-line-grid/invoice-line-grid.component.ts` | Grille des lignes et en-têtes responsive. |
| `MyStocky/src/app/shared/ui/invoice-lines/invoice-line-row/invoice-line-row.component.ts` | Adaptateur d’une ligne. |
| `MyStocky/src/app/features/invoices/components/invoice-business-item.component.ts` | Rendu et édition de la ligne métier. |
| `MyStocky/src/app/features/invoices/models/invoice.model.ts` | `InvoiceLineDraft`, `InvoiceLine`, `ProductContext`, `EffectiveUnitRules`. |
| `MyStocky/src/app/shared/business-selectors/location-selector/location-selector.component.ts` | Icône et chemin canonique de localisation. |
| `MyStocky/src/app/shared/ui/quantity-editor/quantity-editor.component.ts` | Quantité et focus. |
| `MyStocky/src/app/features/invoices/services/location-resolver.service.ts` | Résolution des labels de localisation. |
| `MyStocky/src/app/features/invoices/services/stock-resolver.service.ts` | Stock par unité/localisation et contrôle de disponibilité. |
| `MyStocky/src/app/features/invoices/pages/sales-invoice-detail.page.ts` | Détail read-only et sous-lignes financières. |
| `sales-invoice-detail.page.spec.ts` | Tests existants du détail read-only. |
| `docs/frontend-architecture.md` | Contrat Design System et architecture frontend. |

## 3. A — Current structure / S20.4-A1

### 3.1 Hiérarchie de composants

```text
SalesInvoicePage
└── InvoiceLineGridComponent
    └── InvoiceLineRowComponent
        └── InvoiceBusinessItemComponent
            ├── QuantityEditorComponent
            ├── LocationSelectorComponent
            └── PriceCellComponent
```

La page est correctement structurée selon le pattern Smart/Dumb : la page orchestre via `InvoiceFacade`, la grille relaie les événements et le composant de ligne rend les champs.

### 3.2 Modèle de ligne

`InvoiceLineDraft` contient notamment :

- `designation`, `productId`, `isService` ;
- `quantity`, `unit`, `unitPrice` ;
- `locationCode`, `locationLabel`, `locationSearch` ;
- `stockByUnit`, `stockTotalForUnit`, `baseStockAtLocation` ;
- `baseUnit`, `factorToBaseByUnit` ;
- `availableUnits`, `salesAllowedUnits` ;
- `productContext`, incluant `unitRules`.

La structure permet de représenter les unités composées et la localisation, mais elle mélange dans le même objet des données d’autorité, des projections d’affichage et des données de disponibilité. Cette observation n’est pas une proposition de refonte immédiate : elle devra être traitée uniquement si les tests démontrent une perte d’état.

### 3.3 État de ligne et sélection

Aucun état explicite `activeLineId`, `selectedLineId`, `editingLineId` ou `activeLineIndex` n’a été trouvé dans `SalesInvoicePage`, `InvoiceLineGridComponent`, `InvoiceLineRowComponent` ou `InvoiceBusinessItemComponent.

Le focus actuel est piloté par index :

- après sélection d’un produit, `focusNewLineQuantity()` cible la dernière ligne ;
- les raccourcis clavier ciblent l’index 0 ;
- `focusLineQuantity(index)` et `focusLinePrice(index)` traversent `ViewChildren` ;
- la touche Entrée transfère le focus quantité → prix → paiement.

**Constat :** il existe une gestion de focus fonctionnelle, mais pas de source de vérité visuelle pour la ligne courante.

### 3.4 `trackBy`

La grille utilise `trackByIndex`. Cela évite certaines recréations lors d’une simple mise à jour, mais l’index ne constitue pas une identité stable lorsqu’une ligne est supprimée ou réordonnée.

**Risque à confirmer :** si l’état visuel d’une ligne est ajouté plus tard par index, il pourrait être transféré à une autre ligne après suppression. Une future sélection devra utiliser `lineId` lorsqu’il existe, avec un fallback explicite pour les lignes temporaires.

### 3.5 FormArray

Aucun `FormArray` n’est utilisé. La page de vente repose sur un modèle de drafts piloté par façade et événements Angular. Les champs de ligne utilisent `ngModel` ou des composants de formulaire spécialisés.

**Conséquence UX :** l’état `disabled` est distribué entre `locked`, les règles de ligne et les composants enfants ; il n’existe pas de FormControl unique à inspecter pour prouver l’état verrouillé.

## 4. B — Duplicate location icon root cause

### 4.1 Page interactive de vente

Dans `InvoiceBusinessItemComponent`, la localisation est rendue par :

```html
<app-location-selector
  [selectedCode]="line.locationCode ?? null"
  [selectedLabel]="selectedLocationLabel()"
  ...
/>
```

Dans `LocationSelectorComponent`, lorsque la sélection existe, le pill fermé rend une icône :

```html
<span class="ls-pill-icon" *ngIf="selectedCode">{{ activeIcon() }}</span>
```

Le dropdown rend également des icônes de niveau dans ses options, mais il est conditionnel à `showDropdown`. Dans le code inspecté, aucune seconde icône de localisation n’est ajoutée par `InvoiceBusinessItemComponent` autour du sélecteur.

**Verdict :** duplication de l’icône dans la ligne de vente **non confirmée statiquement**. La représentation principale est actuellement celle du composant canonique `LocationSelectorComponent`.

### 4.2 Détail read-only

`SalesInvoiceDetailPage` ne rend pas la localisation dans le tableau principal des lignes. Une icône de localisation apparaît dans la liste des retours, avec `locationTypeIcon(retour.localisation)`. Elle n’est pas une duplication de la localisation d’une ligne de vente : c’est une représentation d’un retour dans une autre section.

### 4.3 Risque résiduel

Une duplication peut néanmoins apparaître à l’exécution si le slot parent, le CSS ou une version compilée différente ajoute une icône non visible dans les fichiers inspectés. Elle doit être vérifiée par DOM/runtime avant toute suppression.

**Invariant proposé :** une localisation sélectionnée dans une ligne de vente possède une représentation principale unique ; les icônes de dropdown sont contextuelles et ne doivent pas coexister avec une seconde icône persistante dans le même pill.

## 5. C — Composite unit / Unit Lock Contract Audit

### 5.1 Chaîne observée

```text
ProductContext.unitRules
  ├── allowedUnits
  ├── defaultUnit
  ├── stockLimitedMode
  └── lockedUnit
        ↓
InvoiceLineDraft.productContext
        ↓
InvoiceBusinessItemComponent.unitSelectorDisabled()
        ↓
<select [disabled]="unitSelectorDisabled()">
```

Le composant applique :

```ts
unitSelectorDisabled(): boolean {
  return this.line.productContext?.unitRules?.lockedUnit === true;
}
```

et le template lie bien l’état :

```html
<select [disabled]="unitSelectorDisabled()">
```

### 5.2 Ce qui est confirmé

- `lockedUnit === true` entraîne `disabled=true` sur le select dans le composant de ligne ;
- les options viennent prioritairement de `productContext.unitRules.allowedUnits` ;
- à défaut, le composant retombe sur `salesAllowedUnits`, `availableUnits`, puis une liste générique ;
- `lockedUnit` ne semble pas être écrasé dans `unitOptions()`.

### 5.3 Écart UX identifié

Le champ verrouillé n’affiche pas de raison explicite ni d’état textuel `LOCKED`. Le select HTML est disabled, mais aucune indication dédiée du type « Unité imposée par le produit/la règle de stock » n’est rendue dans le `label.unit-cell`.

Cela ne prouve pas que le select est actuellement déverrouillé. Le code statique indique plutôt que le verrouillage est correctement propagé **si** `productContext.unitRules.lockedUnit` est présent et vaut strictement `true`.

### 5.4 Risques à vérifier

1. Lors de `addProductLine`, `linkLineToProduct` ou `loadDraft`, le contexte produit est-il toujours conservé ?
2. Le backend/API envoie-t-il `unitRules.lockedUnit` ou seulement une projection partielle ?
3. Une mise à jour de produit reconstruit-elle la ligne sans `productContext` ?
4. Un événement `lineUnitChanged` peut-il être émis pour une ligne verrouillée via un chemin indirect ?
5. Le bouton disabled est-il remplacé par une autre représentation sur mobile ?

### 5.5 Scénarios contractuels

| Scénario | Résultat statique attendu | Statut |
|---|---|---|
| Produit simple, `5 PIECE` | Select actif si `lockedUnit=false` | NON VÉRIFIÉ runtime |
| Produit composé, `2 CARTON`, facteur 24 | Select selon `allowedUnits` et verrou | NON VÉRIFIÉ runtime |
| Plusieurs unités autorisées | Select actif et options limitées à `allowedUnits` | NON VÉRIFIÉ runtime |
| `lockedUnit=true` | Select disabled, raison visible attendue | Partiellement satisfait : disabled oui, raison non |

## 6. D — Invoice line semantic audit

| Élément | Source | Autorité | Éditable | Visibilité | Doublon observé | Mobile |
|---|---|---|---|---|---|---|
| Nom produit | `InvoiceLineDraft.designation` | façade / produit lié | Oui pour ligne libre ; recherche pour ligne liée | toujours | le titre et l’input coexistent dans la ligne | structure empilée via composant métier | 
| Quantité | `line.quantity` via `QuantityEditorComponent` | façade | Oui si ligne non verrouillée | toujours | pas de doublon structurel | largeur minimale 70px + boutons 44px |
| Unité | `line.unit` / `unitRules.allowedUnits` | contexte produit/backend projeté | Oui sauf `lockedUnit` | produit, pas service | label + select, pas de double icône confirmé | colonne conservée dans la ligne |
| Verrou unité | `unitRules.lockedUnit` | backend via contexte | Non si true | implicitement seulement | aucun indicateur textuel | non explicite |
| Unité de base | `baseUnit` | packaging produit | non | surtout dans hint/stock | peut apparaître via conversion | non vérifié |
| Conversion | `factorToBaseByUnit`, helpers locaux | contexte produit / façade | non | unité composée | affichage dans hint ; aucun verrou visuel | risque de densité |
| Localisation | `LocationSelectorComponent`, `locationCode` | LocationStore/backend | Oui si sélection autorisée | produits stockables | une icône principale dans selector | largeur min 220px du root |
| Prix | `PriceCellComponent`, `line.unitPrice` | façade / pricing | Oui si non locked | toutes lignes | hint prix possible | à vérifier sur petit écran |
| TVA | pas affichée dans `InvoiceBusinessItemComponent` | façade/backend total | indirecte/non présente par ligne | non visible dans la grille | non | reportée au paiement/détail |
| Total | hors ligne, `PaymentSummaryComponent` | façade/backend | non | global | pas de total par ligne dans la grille | global |
| Actions | recherche, suppression, +/- | façade et composants enfants | selon locked | ligne active | plusieurs actions au même niveau | risque de densité |

## 7. E — Density and hierarchy analysis

### 7.1 Niveau actuel

La ligne interactive agrège :

```text
produit + recherche + localisation + stock + avertissement
+ quantité + unité + conversion + prix + gain + suppression
```

La grille ajoute un en-tête à six colonnes : produit, quantité, unité, prix, remise, action. Le composant de ligne contient en réalité davantage de sous-informations que l’en-tête n’en annonce, notamment localisation, stock, gain et conversion.

**Constat :** la hiérarchie A/B/C proposée n’est pas explicitement codée.

- Niveau A : le nom existe, mais l’input de désignation et le statut occupent également un poids visuel important.
- Niveau B : quantité × unité × prix est présent, mais réparti en colonnes indépendantes.
- Niveau C : localisation, stock et conversion sont rendus dans le même bloc dense que le produit.

### 7.2 Détail read-only

Le détail utilise une hiérarchie plus claire : produit/unité/quantité/prix/total dans une ligne principale, puis un sous-row financier extensible. Il n’existe toutefois pas de localisation dans les lignes principales du détail.

## 8. F — Responsive & Navbar Audit

### 8.1 Contraintes relevées

Page interactive :

- workspace `grid-template-columns: minmax(0,2.25fr) minmax(350px,.95fr)` ;
- à `max-width:1320px`, colonne paiement minimale `320px` ;
- à `max-width:1180px`, passage à une colonne ;
- à `max-width:820px`, steps/workbench passent en colonne ;
- `InvoiceLineGridComponent` utilise `overflow-x:auto` ;
- en-tête de grille masqué sous `980px` ;
- en-tête desktop : six colonnes avec plusieurs `minmax` et une action fixe `44px` ;
- `LocationSelectorComponent` impose `min-width:220px`, dropdown `min-width:280px`.

Navbar :

```css
:host-context(.shell.collapsed) .active-workspace { ... }
```

Le layout prévoit explicitement un état de shell réduit, mais aucun état `shell.open` équivalent n’est visible dans le composant. La largeur disponible quand la navbar est ouverte dépend donc du parent et n’est pas prouvée par ce fichier.

### 8.2 Risques

- À largeur intermédiaire avec navbar ouverte, le `min-width:220px` du sélecteur et les contrôles quantité 44px peuvent forcer compression ou scroll horizontal.
- La grille masque son header sous 980px mais ne remplace pas explicitement les labels de colonnes dans la ligne : l’accessibilité et la compréhension mobile doivent être testées.
- La ligne ne possède pas de layout mobile dédié : elle dépend du CSS du composant `InvoiceBusinessItemComponent`, non confirmé comme empilant tous les champs.
- Le paiement passe sous les lignes à 1180px, ce qui peut allonger fortement le parcours sur laptop ou tablette.
- `overflow-x:auto` est une stratégie de secours, pas une preuve d’adaptation hiérarchique.

### 8.3 Matrice runtime requise

| Configuration | Statut audit statique |
|---|---|
| Desktop navbar fermée | structure prévue, NON VÉRIFIÉ visuellement |
| Desktop navbar ouverte | hook shell collapsed prévu, état ouvert NON VÉRIFIÉ |
| Laptop | breakpoint 1320/1180 présent, NON VÉRIFIÉ |
| Tablet | breakpoint 820/980 partiel, NON VÉRIFIÉ |
| Mobile | header masqué et overflow autorisé, UX NON VÉRIFIÉE |

## 9. G — Current line focus and border/selection states

### 9.1 Focus

Le focus clavier existe et est relativement bien orchestré : recherche produit, quantité de nouvelle ligne, prix, montant de paiement et raccourcis globaux.

Il n’existe cependant pas de focus visuel au niveau de la carte/ligne elle-même :

- aucun `activeLineId` ;
- aucun `[class.active]` ou `[class.selected]` au niveau de `InvoiceLineGridComponent`/`InvoiceLineRowComponent` ;
- aucun `scrollIntoView` pour la ligne courante ;
- les états `:focus` sont attachés aux contrôles enfants seulement.

**Verdict :** le focus DOM existe ; la notion UX de « ligne courante » n’existe pas encore.

### 9.2 Encadrement et sélection

Dans les fichiers inspectés :

- aucune classe `active`, `selected` ou `editing` n’est appliquée à la ligne métier ;
- le sélecteur de localisation possède ses propres états `active`, `selected`, `focused` dans son dropdown ;
- le champ quantité possède un halo `:focus` ;
- le détail read-only possède un état `expanded` par index pour les sous-détails financiers ;
- la ligne de détail n’a pas d’état active/selected, seulement `expanded`.

**Conclusion :** il n’y a pas de multiplication de bordures de ligne confirmée. Le risque est plutôt l’absence d’une hiérarchie visuelle de ligne courante.

## 10. H — Architecture and invariant assessment

### Conforme / positif

- séparation claire entre page, grille, row et composant métier ;
- façade comme point d’orchestration de la vente ;
- localisation déléguée à un sélecteur réutilisable et fondé sur `location-path` ;
- `lockedUnit=true` est propagé jusqu’au `disabled` du select dans le composant de ligne ;
- état global de vente, confirmation, paiement et brouillon sont gérés par la façade ;
- détail facture et vente interactive restent deux workflows distincts.

### Écarts / risques

1. L’état `locked` de l’unité est techniquement appliqué mais pas expliqué à l’utilisateur ; `readonly`/`disabled`/`locked` ne sont pas distingués visuellement.
2. La ligne courante n’a pas de source de vérité ni d’état visuel.
3. La hiérarchie produit / transaction / secondaire n’est pas explicitement structurée.
4. La grille dépend de minima de largeur et de scroll horizontal sans fallback mobile sémantique démontré.
5. `trackByIndex` fragilise toute future sélection persistante par ligne.
6. La TVA et le total par ligne ne sont pas visibles dans la grille interactive ; ce choix peut être intentionnel mais doit être confirmé UX.
7. Le contrat de conversion est exposé dans le draft via `factorToBaseByUnit` et plusieurs helpers ; aucune preuve de violation backend n’est déduite dans cet audit de vente, mais l’autorité de ces facteurs doit rester celle du contexte produit/backend.

## 11. I — Minimal change plan (sans exécution)

### P0 — À confirmer avant patch

1. Capturer le DOM réel de la page `/app/invoices/sale?invoiceId=...` avec une ligne composée et une localisation sélectionnée.
2. Vérifier si la duplication d’icône est réellement présente ; ne supprimer aucune icône sur simple hypothèse.
3. Vérifier le payload de `loadDraft`, `addProductLine` et `linkLineToProduct` pour confirmer la présence de `productContext.unitRules.lockedUnit`.

### P1 — Corrections minimales candidates

1. Ajouter une indication UX explicite lorsque `lockedUnit=true`, sans rendre l’unité modifiable.
2. Introduire une seule source de vérité pour la ligne courante, de préférence une identité stable de ligne ; ne pas ajouter `activeLineIndex` si `lineId` peut être utilisé.
3. Ajouter une classe visuelle unique de ligne active, avec focus accessible et `scrollIntoView` seulement lorsque nécessaire.
4. Remplacer progressivement la grille compacte par une structure responsive à niveaux A/B/C, sans modifier les contrats de calcul ou de stock.
5. Adapter les labels mobiles lorsque l’en-tête est masqué ; ne pas se contenter de l’overflow horizontal.
6. Revoir les `min-width` du sélecteur de localisation uniquement après mesure runtime avec navbar ouverte.

### NON autorisé dans ce chantier d’audit

- modifier l’autorité des unités, prix, TVA, stock ou localisation ;
- recalculer des facteurs de conversion dans la page ;
- changer les endpoints ou DTOs ;
- supprimer une icône ou un champ sans preuve DOM et décision UX ;
- refondre globalement le design system ;
- modifier `/:invoiceId` en éditeur inline.

## 12. J — Tests requis

### Unitaires ciblés

- `lockedUnit=true` rend le sélecteur disabled ;
- `lockedUnit=false` conserve uniquement `allowedUnits` ;
- perte/rechargement de `productContext` ne doit pas déverrouiller silencieusement une unité verrouillée ;
- ajout, liaison et suppression de ligne préservent l’identité ou réinitialisent explicitement la ligne active ;
- focus quantité/prix fonctionne avec plusieurs lignes ;
- location selector rend une seule icône dans le pill fermé ;
- aucune ligne active n’est ajoutée par défaut sans action utilisateur ;
- les calculs de prix/stock restent délégués aux services/façade existants.

### Tests de composant / accessibilité

- nom accessible de chaque quantité, unité, prix et localisation ;
- raison visible et traduite pour l’unité verrouillée ;
- focus visible conforme clavier ;
- ligne active identifiable sans dépendre uniquement de la couleur ;
- labels présents lorsque l’en-tête de grille est masqué ;
- RTL et navigation clavier du sélecteur de localisation.

### Runtime / E2E

| Scénario | Vérification |
|---|---|
| Produit simple | `5 PIECE`, unité éditable selon règle effective |
| Produit composé verrouillé | `2 CARTON`, select disabled et raison visible |
| Produit composé multi-unités | options limitées à `allowedUnits` |
| Localisation | une icône dans le pill fermé, options avec icônes uniquement dans dropdown |
| Ligne courante | ajout puis édition d’une ligne, focus et encadrement uniques |
| Suppression | la ligne active ne se transfère pas incorrectement à la ligne suivante |
| Navbar fermée/ouverte | pas de compression illisible ni duplication |
| Laptop/tablette/mobile | hiérarchie et actions utilisables sans scroll horizontal obligatoire |
| Paiement | transition ligne → paiement sans perte de focus ou de contexte |

## 13. Verdict S20.4-A

**🟡 IMPROVEMENT — audit structurel concluant, correction non commencée.**

Les symptômes ne sont pas tous confirmés comme bugs :

- la duplication de l’icône de localisation n’est pas démontrée dans le code statique ;
- le verrouillage `lockedUnit` est propagé correctement jusqu’au select lorsque le contexte produit est présent ;
- l’absence d’un message explicatif pour l’unité verrouillée est confirmée ;
- l’absence d’une source de vérité et d’un encadrement pour la ligne courante est confirmée ;
- les contraintes responsive et navbar sont identifiées, mais non validées visuellement/runtime ;
- la densité de ligne est objectivement élevée et ne possède pas encore une hiérarchie A/B/C explicite.

## 14. CODE / TEST / RUNTIME / UX / NON VÉRIFIÉ

| Axe | Résultat |
|---|---|
| CODE | Structure et contrats statiques inspectés ; aucun code modifié. |
| TEST | Tests existants lus ; aucun test exécuté dans cette passe. |
| RUNTIME | DOM réel, viewport, navbar ouverte, payloads runtime et comportement de focus non exécutés. |
| UX | Audit statique détaillé ; PASS UX non déduit d’un build ou de tests unitaires. |
| NON VÉRIFIÉ | Duplication DOM réelle, persistance de `productContext` après chaque mutation, responsive visuel, lecteurs d’écran, performance et comportement tactile. |

## 15. Nouvelles régressions / erreurs préexistantes

**Nouvelles régressions introduites :** aucune ; aucune modification n’a été effectuée.

**Risques préexistants observés :** densité élevée, verrou sans explication, absence de ligne courante visuelle, responsive dépendant de minima/overflow, `trackByIndex` non adapté à une future sélection persistante.

## 16. Critère de passage à S20.4-B

S20.4-B ne doit commencer qu’après confirmation runtime des trois points suivants :

1. le bug réel de duplication d’icône, s’il existe ;
2. la conservation de `productContext.unitRules.lockedUnit` pendant chargement de brouillon, ajout et liaison de produit ;
3. la matrice de responsive/navbar sur les vues desktop, laptop, tablette et mobile.

Après cette confirmation, appliquer uniquement le plus petit patch nécessaire et exécuter les tests ciblés puis la régression frontend.
