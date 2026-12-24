# RC1.3 — Invoice Line Grid UX Audit

**Date**: 2026-07-10
**Baseline**: RC-1-FREEZE (`04458f3`)
**Audit for**: RC1.3.1 → RC1.3.x extraction & UX improvements

---

## 1. État actuel

### 1.1 Structure de la grille

```text
sales-invoice.page.ts                     ← tout est inline
│
├── .line-grid.business-items.sale-items  ← wrapper (div + *ngIf)
│   ├── .table-head.business-head         ← 6-col header (inline template)
│   ├── app-invoice-business-item         ← ×N (standalone, 617 lignes)
│   │    ├── product-cell                 ← designation + stock + locations
│   │    ├── quantity-stepper             ← - / input / +
│   │    ├── unit-cell                    ← selecteur unité
│   │    ├── price-cell                   ← input prix TTC
│   │    ├── discount-cell                ← input + toggle %/$
│   │    ├── gain-cell (optional)         ← marge (si prix achat dispo)
│   │    └── action-cell                  ← bouton supprimer
│   └── .line-footer                      ← inline template + bouton "Ajouter article"
│
├── product-search                        ✅ extrait
├── invoice-header                        ✅ extrait
├── payment-summary                       ✅ extrait
└── smart-action-dock                     ⏳ inline
```

### 1.2 Fichiers concernés

| Fichier | Rôle | Lignes CSS |
|---|---|---|
| `sales-invoice.page.ts:140-179` | Template inline : wrapper, header, grid, footer | ~8 lignes inline |
| `styles.css:1067-1289` | Styles globaux `.business-items`, `.business-head`, `.business-item`, `.quantity-stepper`, `.line-footer`, responsive | ~220 lignes |
| `styles.css:578-754` | Styles `.line-grid`, `.table-head`, `.line`, `.designation-cell`, `.product-cell`, `.line-input-group`, `.line-details` | ~180 lignes |
| `invoice-business-item.component.ts` | Composant ligne (template + styles + classe) | 617 lignes |

### 1.3 Colonnes actuelles (6-col grid)

| # | Colonne | Contenu | Taille (base) |
|---|---|---|---|
| 1 | Produit | Initiales + designation input + suggestions + stock/locations | `minmax(230px, 1.5fr)` |
| 2 | Qté | Stepper (- / input / +) | `minmax(132px, .72fr)` |
| 3 | Unité | Selecteur unités ou badge service | `minmax(86px, .44fr)` |
| 4 | Prix | Input prix TTC (readonly si produit lié) | `minmax(94px, .48fr)` |
| 5 | Remise | Input + toggle %/$ (si produit ou service) | `minmax(88px, .42fr)` |
| 6 | Action | Bouton supprimer | `34px` |

Colonne optionnelle (7e) : **gain-cell** (marge) — visible uniquement si `!line.isService && purchasePrice() > 0`.

### 1.4 Flux de données

```
Page (SalesInvoicePage)
  │
  │  facade.lines()          ← InvoiceFacade (signal)
  │  facade.lineSuggestions()  ← suggestions par ligne
  │  facade.saving() / facade.createdInvoice()
  │
  ├──→ [line] app-invoice-business-item
  │       │
  │       ├── (changed)        → facade.touchCart()
  │       ├── (unitChanged)    → facade.onLineUnitChanged(i)
  │       ├── (designationChanged) → facade.onLineDesignationChanged(i)
  │       ├── (search)         → facade.searchLineProduct(i)
  │       ├── (linkProduct)    → facade.linkLineToProduct(i, $event)
  │       ├── (increment)      → facade.incrementLineQuantity(i)
  │       ├── (decrement)      → facade.decrementLineQuantity(i)
  │       ├── (quantityEnter)  → focusLineQuantity(i)
  │       ├── (priceEnter)     → focusLinePrice(i)
  │       ├── (priceSubmit)    → focusPaymentAmount()
  │       ├── (discountChange) → facade.touchCart()
  │       └── (remove)         → facade.removeLine(i)
  │
  └──→ .line-footer
        └── (click) "Ajouter" → facade.addManualLine()
```

---

## 2. Analyse UX — Problèmes classés

### P0 — Bloquant pour l'usage caisse

| # | Problème | Localisation | Impact |
|---|---|---|---|
| P0.1 | **Boutons ± tactiles trop petits** (34×38px) | `quantity-stepper` | Impossible à taper rapidement sur écran tactile 15". La recommandation minimum est 44×44px (Apple HIG) |
| P0.2 | **Bouton supprimer textuel fragile** | `action-cell` | Pas de feedback visuel, pas de confirmation. Un clic malencontreux supprime la ligne sans recours |
| P0.3 | **Aucun feedback après ajout/modification ligne** | Grid entière | Le scanner ou clavier ajoute une ligne → le vendeur ne voit pas de confirmation visuelle (animation, highlight) |
| P0.4 | **Champ remise masqué pour lignes libres** | `discount-cell` | `*ngIf="line.productId \|\| line.isService"` → une ligne libre ne peut pas avoir de remise, même si le vendeur en a besoin |

### P1 — Ergonomie dégradée

| # | Problème | Localisation | Impact |
|---|---|---|---|
| P1.1 | **Colonne gain/marge = espace perdu** | `gain-cell` | Affiche la marge pour les produits avec prix achat. Sur un écran de caisse (pas de dashboard), c'est une information technique non utile au vendeur |
| P1.2 | **Cellule produit surchargée** | `product-cell` | Empile designation input + suggestions + location select + badge stock + warning stock → hauteur de ligne excessive |
| P1.3 | **Grille trop dense sous 1280px** | `.business-head` / `.business-item` | Les colonnes rétrécissent mais deviennent illisibles : les labels sont tronqués, les inputs trop petits |
| P1.4 | **Scroll horizontal sur `.business-items`** | `styles.css:1069` | `overflow-x: auto` peut causer un scroll indésirable quand la grille est trop large pour le conteneur |
| P1.5 | **Pas de raccourci clavier pour supprimer ligne** | `action-cell` | Le vendeur doit cliquer le bouton ou utiliser la souris. Pas de `Suppr` / `Backspace` / `Ctrl+Del` focalisé |
| P1.6 | **Focus navigation ligne→ligne absente** | Grid entière | Une fois sur une ligne, pas de tabulation structurée entre les cellules (designation → qty → price → ligne suivante) |

### P2 — Améliorations souhaitables

| # | Problème | Localisation | Impact |
|---|---|---|---|
| P2.1 | **Pas d'animation d'entrée/sortie** | Grid entière | Les lignes apparaissent/disparaissent instantanément, pas de fluidité |
| P2.2 | **Pas de mode compact** | Grid entière | Pas de variante dense pour les écrans avec beaucoup de lignes (20+) |
| P2.3 | **Pas de sélection de ligne** | Grid entière | Impossible de surligner une ligne pour action groupée |
| P2.4 | **Pas de réordonnancement** | Grid entière | Les lignes suivent l'ordre d'ajout, pas de drag-and-drop ni boutons monter/descendre |
| P2.5 | **Prix affiché sans devise** | `price-cell` | Le champ input ne montre que le nombre, pas le symbole devise (contrairement aux suggestions) |

---

## 3. Architecture cible

### 3.1 Arbre proposé

```text
shared/ui/invoice-lines/
│
├── invoice-line-grid.component.ts/html/scss
│   └── Orchestrateur : wrapper, header, footer, *ngFor
│       ├── Inputs : lines, suggestions, locked, totalLabel, manualLineEnabled
│       ├── Outputs : remove, addManualLine, reorder, ...
│       └── Dépendances : InvoiceLineRowComponent
│
├── invoice-line-row.component.ts/html/scss
│   └── Une ligne facture (remplace app-invoice-business-item)
│       ├── Inputs : line, index, locked, suggestions, modes
│       ├── Outputs : (inchangés vs composant actuel)
│       ├── Enfant : QuantityEditorComponent
│       │           PriceCellComponent (optionnel)
│       └── Note : conserve toute la logique stock/discount actuelle
│
├── quantity-editor.component.ts/html/scss
│   └── Stepper tactile : - / input / +
│       ├── Inputs : value, min, max, step, locked, size ('sm'|'md'|'lg')
│       ├── Outputs : valueChange, increment, decrement, enter
│       └── Design : boutons ≥44px, retour haptique visuel, validé tactile
│
└── price-cell.component.ts/html/scss
    └── Affichage et édition du prix TTC
        ├── Inputs : value, currency, locked, readonly
        ├── Outputs : valueChange, enter
        └── Design : input avec symbole devise intégré, focus large
```

### 3.2 Responsabilités

| Composant | Business logic | UI logic | Scope |
|---|---|---|---|
| `InvoiceLineGrid` | Aucune | Header/footer/responsive | Présentation |
| `InvoiceLineRow` | Stock, discount, unit (inchangé) | Template ligne | Domaine facture |
| `QuantityEditor` | Aucune | Stepper tactile, validation min/max | Réutilisable |
| `PriceCell` | Aucune | Format prix, input devise | Réutilisable |

### 3.3 Contraintes strictes

❌ **Ne pas toucher** :
- `InvoiceFacade` — aucun changement de méthode ni signature
- `InvoiceDomainService` — aucun changement de calcul
- `InvoiceLineDraft` — aucun champ ajouté/supprimé
- Stock backend — aucune requête supplémentaire
- Modèle de données facture

✅ **Uniquement** :
- Extraction UI (`shared/ui/invoice-lines/`)
- Design System : `smp-number-input`, `smp-quantity-stepper`
- Ergonomie POS : boutons ≥44px, focus cycle, feedback visuel
- Rétrocompatibilité : `InvoiceBusinessItemComponent` conservé jusqu'à la fin de RC1.3

---

## 4. Plan RC1.3 (phases)

### RC1.3.1 — Audit (ce document) ✅

### RC1.3.2 — QuantityEditorComponent

Créer le stepper tactile réutilisable :

```
shared/ui/quantity-editor.component.ts
```

- Boutons `-` / `+` avec min-height 44px
- Input au centre avec validation
- Support clavier (`Enter` = emit, `ArrowUp`/`ArrowDown`)
- Mode compact pour lignes denses
- Pas de dépendance métier

### RC1.3.3 — PriceCellComponent

Créer la cellule prix réutilisable :

```
shared/ui/price-cell.component.ts
```

- Input with `CurrencyService.symbol()` intégré
- Mode readonly / edit
- Focus highlight
- Enter → emit submit

### RC1.3.4 — Extraire InvoiceLineGridComponent

Déplacer depuis `sales-invoice.page.ts` :
- `.line-grid.business-items.sale-items` wrapper
- `.table-head.business-head` header
- `.line-footer` footer
- `*ngFor="app-invoice-business-item"`

Le composant n'ajoute ni ne supprime de fonctionnalité — pure extraction.

### RC1.3.5 — Extraire InvoiceLineRowComponent

- Créer `InvoiceLineRowComponent` qui englobe `InvoiceBusinessItemComponent`
- Interface propre avec inputs/outputs typés
- Migration des templates d'événements

### RC1.3.6 — Finalisation tactile + clavier

- Remplacer les steppers internes de `InvoiceBusinessItemComponent` par `QuantityEditorComponent`
- Remplacer `price-cell` par `PriceCellComponent`
- Ajouter `smp-number-input` sur les champs prix/quantité
- Valider cycle focus : ligne → qty → price → next line → ...
- Valider 20 lignes sans souris

---

## 5. Tests acceptation RC1.3 (globaux)

| Cas | Résultat attendu |
|---|---|
| Ajout 20 lignes produit (scanner + suggestions) | fluide, pas de scroll intempestif |
| Modification quantité tactile (-/+) | boutons ≥44px, hit test pass |
| Suppression ligne | feedback visuel, focus repositionné |
| Cycle focus clavier (Enter) | ligne → qty → price → ligne suivante |
| Mode responsive <980px | grille passe en 1 colonne lisible |
| RTL | alignement correct, pas de casses |
| Prix avec devise | symbole affiché dans le champ |
| Remise sur ligne libre | accessible |
| Build (`ng build`) | 0 nouvelle erreur |
| Tags | `RC1.3-*` après chaque phase |

---

## 6. Risques

| Risque | Mitigation |
|---|---|
| `InvoiceBusinessItemComponent` (617 lignes) = extraction complexe | Extraire uniquement le wrapper grid en RC1.3.4 ; laisser le composant ligne interne inchangé. Extraction ligne reportée si trop risqué |
| Styles globaux `styles.css` = 400+ lignes liées à la grille | Ne PAS supprimer les anciens sélecteurs globaux tant que `.business-items` est utilisé. Copier vers le composant extrait, garder les deux en parallèle |
| Changement de taille des boutons (34→44px) peut casser la grille 6-col | Tester sur 1280px, 1500px, et `shell.collapsed` |
| `overflow-x: auto` peut disparaître avec l'extraction | S'assurer que le nouveau composant gère le débordement proprement |
