# PRODUCT SEARCH UX AUDIT — RC1.2

Date: 2026-07-10
Component: `ProductBusinessSearchComponent` (products/components/)
Page: `sales-invoice.page.ts`
Audit type: Pre-refactoring baseline — full product-add cycle

---

## Section 1 — Cartographie du flux actuel

### Le parcours complet

```
[Scanner USB / Clavier]
         ↓
Champ de recherche (ProductBusinessSearchComponent)
         ↓
180ms debounce → ProductRepository.search(term, page, size)
         ↓
Suggestions affichées (max 6)
         ↓
Click / Entrée → select(product)
         ↓
productSelected.emit(product) → page
         ↓
facade.addProductLine(product) → domainService.addProductLine(lines, product, locationMap)
         ↓
Ligne ajoutée (quantité = 1, prix = pricing résolu)
         ↓
Stock hydraté (hydrateLineStock)
         ↓
[FIN — aucun focus automatique]
```

### Composants impliqués

| Étape | Composant | Fichier |
|-------|-----------|---------|
| Saisie | `ProductBusinessSearchComponent` | `products/components/product-business-search.component.ts` |
| Recherche | `ProductRepository.search()` | `products/data/product.repository.ts` |
| Ajout ligne | `InvoiceFacade.addProductLine()` | `invoices/services/domain/invoice-facade.service.ts` |
| Règles ligne | `InvoiceDomainService.addProductLine()` | `invoices/services/domain/invoice-domain.service.ts` |
| Scanner | `BarcodeScannerService` | `core/services/barcode-scanner.service.ts` |
| Raccourcis | `InvoiceKeyboardShortcutsService` | `invoices/services/invoice-keyboard-shortcuts.service.ts` |
| Services | `ServiceRegistry` | `invoices/services/service-registry.service.ts` |

---

## Section 2 — Recherche

### 2.1 Saisie clavier

**Actuel :** `(input)="onInput()"` → `terms.next(query)` → 180ms debounce → `search(term)` → API.

Problèmes :
- Le debounce à 180ms est bon pour la saisie clavier mais mauvais pour le scanner
- La recherche API est appelée sur chaque frappe (après debounce)
- Pas de cache local des résultats

### 2.2 Scanner USB (keyboard wedge)

**Actuel :** Supporté uniquement via `window.electronAPI?.onBarcodeScanned`. Le scanner USB standard (qui émet des keydown) n'est PAS supporté.

Problème P0 : Un scanner USB standard écrit des caractères dans le champ actif suivis de Enter. Le composant reçoit chaque caractère un par un avec 180ms debounce. La recherche ne commence qu'après 180ms de silence → perte de temps. Pire : si le scanner est lent (>180ms entre caractères), la recherche part sur une chaîne tronquée.

### 2.3 Recherche par code-barres / référence

**Actuel :** `findExact()` cherche une correspondance exacte sur `barcode`, `reference`, ou `designation`. Si trouvé → `select(product)` direct (pas de suggestions). Sinon → suggestions.

Problème :
- Le matching exact est insensible à la casse, OK
- Mais si `maxResults=6` et l'exact match n'est pas dans les 6 premiers, il n'est pas détecté

### 2.4 Recherche approximative

**Actuel :** Aucune. La recherche API est un `search(term, page, size)`. Selon l'implémentation du backend, ça peut être LIKE, full-text, ou exact.

### 2.5 Temps de réponse

**Actuel :** Non mesuré. Aucun indicateur de chargement pour l'utilisateur pendant la recherche.

| Métrique | Actuel | Cible |
|----------|--------|-------|
| Debounce saisie | 180ms | 150ms (détection scan intégrée) |
| Délai suggestion | Dépend du réseau | < 200ms (cache local) |
| Feedback chargement | Texte "Searching..." | Oui (déjà présent) |

---

## Section 3 — Suggestions

### 3.1 Informations affichées

```html
<button class="suggestion">
  <span class="avatar">{{ initials(product) }}</span>
  <div>
    <strong>{{ product.designation }}</strong>
    <small>{{ meta(product) }}</small>   <!-- Référence + Code-barres + Catégorie -->
  </div>
  <b>{{ product.stockTotal }}</b>
</button>
```

**Affiché :** Initiales, désignation, référence, code-barres, catégorie, stock total.

**Non affiché :** Prix, unité, conditionnement.

Problème P1 : Le prix n'apparaît pas dans les suggestions. Un commerçant qui a plusieurs conditionnements (pièce, carton, palette) ne voit pas le prix avant la sélection.

### 3.2 Ordre des résultats

**Actuel :** Déterminé par l'API backend. Le composant ne trie pas.

### 3.3 Badge service

**Actuel :** Les services utilisent un bouton séparé (`.service-btn`), pas la recherche produit. OK.

---

## Section 4 — Ajout de ligne

### 4.1 Règles métier (`InvoiceDomainService.addProductLine`)

1. Si le produit existe déjà → **incrémente la quantité de 1** (pas de doublon)
2. Sinon → crée une ligne avec `quantity=1`, `unitPrice` résolu par `PricingResolver`
3. `lineId` est généré côté facade

Problème : L'incrémentation sur produit existant est un comportement silencieux. L'utilisateur ne voit pas que la quantité a été modifiée plutôt qu'une nouvelle ligne créée.

### 4.2 Ligne ajoutée → stock hydraté

Après `addProductLine`, un appel `hydrateLineStock()` est fait. Le composant de ligne affiche un état de chargement pendant ce temps.

### 4.3 Ligne manuelle

`addManualLine()` crée une ligne vide (designation = '', quantity = 1, unitPrice = 0). L'utilisateur doit tout remplir.

---

## Section 5 — Gestion des services

### 5.1 Flux actuel

```
Bouton service dans .service-buttons
         ↓
facade.addServiceLine(type)
         ↓
domainService.addServiceLine(lines, type)
         ↓
Ligne ajoutée avec unitPrice = config.defaultUnitPrice
```

### 5.2 Problème P0 — Prix à 0

Si le service n'a pas de prix configuré (`defaultUnitPrice = 0`), la ligne est créée à 0€. Validation totale à 0 → message "Le montant total doit être supérieur à zéro". L'utilisateur ne comprend pas pourquoi.

**Cible :** Si `unitPrice = 0` → dialogue de saisie de prix avant ajout.

### 5.3 Services inactifs

Les services inactifs ne sont pas affichés (filtrés par `getBillable()`). OK.

---

## Section 6 — Focus et navigation clavier

### 6.1 Cycle focus actuel

| Action | Focus après |
|--------|-------------|
| `select(product)` | Reste sur le champ recherche (query = designation) |
| Enter sur recherche | Appelle `confirmScan()` → `select()` |
| Click suggestion | Appelle `select()` |
| F2 | `focusSearch()` |
| F4 | `focusBarcode()` → `clear()` → `focusInput()` |
| Ajout ligne (page) | Aucun focus automatique (sauf `focusLineQuantity(i)` via raccourci F? — pas de touche dédiée) |
| Service ajouté | Aucun focus |

### 6.2 Problème P0 — Pas de retour automatique sur la recherche

Après `facade.addProductLine()`, le focus n'est pas repositionné sur le champ de recherche. L'utilisateur doit presser F2 (ou cliquer) pour continuer à scanner.

**Cible :** `select(product)` → `productSelected.emit()` → page appelle `addProductLine()` → page appelle `productSearch.focusInput()`.

### 6.3 Raccourcis clavier existants

| Touche | Action |
|--------|--------|
| F2 | Focus recherche |
| F4 | Focus recherche (après clear) |
| F8 | Valider paiement |
| Escape | Clear recherche / blur input |
| Ctrl+N | Nouvelle vente |

**Raccourcis manquants :**
- Focus quantité ligne (F5 ?)
- Focus prix ligne (F6 ?)
- Supprimer ligne
- Incrémenter / décrémenter quantité

---

## Section 7 — Écarts avec l'architecture RC-1

| Principe ADR | Conformité | Note |
|-------------|------------|------|
| ADR-004 (domaine) | ✅ | Search = domaine CATALOGUE |
| ADR-005 (header) | ✅ | Search indépendant du header |
| ADR-006 (keyboard) | ❌ | Scanner USB non supporté, focus non retourné |
| Composant autonome | ✅ | ProductBusinessSearchComponent = standalone |
| Cycle ajout sans souris | ❌ | Impossible sans F2 après chaque ligne |
| Service prix 0 | ❌ | Aucune protection contre ligne à 0€ |

---

## Section 8 — Plan RC1.2.1 → RC1.2.4

### RC1.2.1 — Scanner universel + recherche instantanée

Objectif : Support de tout scanner USB sans condition Electron.

- `BarcodeScannerService` détecte les scans par intervalle inter-caractères (< 50ms)
- Supprime le debounce sur détection de scan
- Recherche immédiate sans attendre Enter
- Compatible keyboard wedge (CR/LF/CR+LF)

Livrable : scan détecté en moins de 100ms après la fin de la saisie.

### RC1.2.2 — Cycle focus automatique

Objectif : Après chaque ajout de ligne, le focus retourne sur la recherche.

- `ProductBusinessSearchComponent.select()` → émet l'événement
- Page écoute `productSelected` + appel `productSearch.focusInput()` après `addProductLine()`
- Même comportement pour les services
- Test : 20 lignes ajoutées sans souris

Livrable : Le caissier peut enchaîner 20 scans sans toucher la souris.

### RC1.2.3 — Suggestions enrichies

Objectif : Afficher le prix dans les suggestions.

- Ajouter `product.unitPrice` ou `product.salePrices` dans la carte suggestion
- Afficher l'unité et le conditionnement
- Option : afficher les prix par unité si plusieurs conditionnements

Livrable : Le commerçant voit le prix avant la sélection.

### RC1.2.4 — Gestion des services + dialogue prix

Objectif : Pas de ligne service à 0€ sans confirmation.

- Si `unitPrice = 0` pour un service → dialogue de saisie de prix
- Prix minimum configurable par service
- Focus recherche après ajout service (comme produit)

Livrable : Impossible de créer une facture avec une ligne service à 0€ par accident.

---

## Section 9 — Objectif mesurable

> **Un caissier doit pouvoir créer une facture de 20 lignes sans toucher la souris.**

Critères de succès :
1. Scanner USB reconnu automatiquement
2. Chaque scan → ajout ligne → focus retourné sur recherche
3. Suggestions visibles avec prix
4. Services avec prix configurés ajoutés sans interruption
5. Services sans prix → dialogue rapide → ajout
6. Raccourcis clavier : F2 (recherche), F5 (quantité), F6 (prix), F8 (paiement)
7. Temps total pour 20 lignes < 60 secondes avec scanner
