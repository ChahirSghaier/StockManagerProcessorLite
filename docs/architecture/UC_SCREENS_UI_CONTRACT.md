# UC_SCREENS_UI_CONTRACT

> Contrat d'écrans UC — Passe UI des Use Cases « Emplacements » (UC1–UC7)
> Statut : **FIGÉ — déposé avant implémentation** (16/08/2026)
> Périmètre : **UI/i18n/navigation uniquement** — aucun changement backend, aucune nouvelle règle métier.

## 0. Normes transverses

| Norme | Source | Application |
|---|---|---|
| **C18** hiérarchie | `UX_UI_CONTRACT.md` | Page de détail = (1) en-tête avec identité + statut en badge en tête, (2) actions primaires dans une barre d'action persistante, (3) contenu en sections titrées. |
| **C19** états | `UX_UI_CONTRACT.md` | 6 états normalisés : `loading` (skeleton), `empty`, `error` (bloc + retry), `forbidden` (redirect `/app/forbidden`), `unavailable` (contexte localisation), `success` (message clair + retour). |
| **U7** badges | `UX_UI_ERGONOMICS_SECURITY_RECON.md` | Même vocabulaire visuel des badges entre listing, détail et configuration (Système / Actif / Inactif / type / code). |
| **i18n** | Règle chantier | **Aucune clé brute à l'écran** : toute clé utilisée existe en `fr` et `ar` ; fallback = libellé métier, jamais la clé. |
| **Règle UC** | Règle chantier | L'interface **consomme** la policy (E4/E5) et les endpoints existants ; elle ne les reconstruit ni ne les duplique. **Aucun champ Code éditable** (généré backend). |
| **Backend** | Règle chantier | Gelé (HEAD `86a74da`) — aucune modification pendant toute la passe. |

Structure homogène de chaque écran UC :

```
En-tête identité (+ statut en badge)
  ↓
Contexte (emplacement concerné / parent / état actuel)
  ↓
Action principale (formulaire ou opération)
  ↓
Contraintes métier affichées (seulement celles pertinentes)
  ↓
Actions (Annuler · Enregistrer / Confirmer)
  ↓
Retour (confirmation claire + retour vers l'écran logique précédent)
```

## UC1 — Créer un emplacement

- **Écran** : `locations/new` (et mode création de `locations`) — `stock-location-config.page.ts`.
- **Séquence** : **1. Type → 2. Parent → 3. Informations → 4. Confirmation**.
- **Contenu** :
  1. En-tête : titre/sous-titre mode création (déjà traduits).
  2. Contexte : carte de type sélectionnée (description), parents filtrés par `parentCandidatesForKind` (policy E4) — **aucun choix impossible proposé**.
  3. Informations : `Nom*` (placeholder « Nom de l'emplacement ») + **hint « Le code sera généré automatiquement »** (aucun champ Code).
  4. Confirmation : bouton primaire « Créer un emplacement » ; message de succès avec libellé ; **retour → `/app/stock/locations`** (l'arbre rechargé par le store — **plus jamais `/app/stock/organization`**).
- **Contraintes affichées** : champ requis visibles (`*`), erreurs backend mappées (doublon / parent inconnu).
- **Critères de test** : navigation post-création vers `locations` ; hint visible ; ordre Type→Parent→Nom dans le DOM ; parents filtrés (DOM).

## UC2 — Consulter un emplacement (détail)

- **Écran** : `locations/:code` — `stock-location-detail.page.ts` (ADMIN + AGENT).
- **Structure cible (C18/U7)** : identité + statut **en badge d'en-tête**, sections titrées : **Informations, Hiérarchie, Stock, Enfants, Actions** ; vocabulaire badges identique au listing (Système/Actif/Inactif + type + code).
- **Contenu existant à conserver** : KPIs (produits/quantité/mouvements), filtres période/source/SKU/catégorie, table produits, table mouvements, panneau enfants.
- **Retour** : bouton « Stock » (retour dashboard stock) + « Configurer » (ADMIN → `:code/config`).
- **Critères de test** : badge statut en tête ; sections titrées ; cohérence badge avec le listing ; états C19.

## UC3 — Modifier un emplacement (configuration)

- **Écran** : `locations/:code/config` — `stock-location-config.page.ts` mode édition.
- **Contenu** : fiche contrôlée (« Configurer » : Nom, Description, Ordre d'affichage, Parent) ; contraintes (`canArchive`, `isSystemLocation` — pas d'archivage/`désactivation` d'une racine système) affichées **comme contexte**, pas comme bloc de règles ; boutons **Annuler · Enregistrer** ; actif/inactif dans la barre d'action (UC5).
- **Critères de test** : bouton Annuler → retour `locations/:code` ; Enregistrer → message succès + retour détail ? (arbitré : le succès affiché sur place, retour par navigation explicite).

## UC4 — Changer de parent

- **Écran** : sélecteur parent du mode édition (UC3).
- **Contenu** : options = `parentCandidatesForKind` (policy) **moins** les descendants (`collectDescendantCodes` — anti-cycle) ; libellés `label || code` ; **aucune option impossible** ; hint i18n expliquant la contrainte sans exposer la policy (« Un rayon ne peut pas dépendre d'un domicile »).
- **Critères de test** : options exactes (DOM) — pas de DOMICILE/STORAGE_AREA en parent ; descendant absent ; aucun cycle possible (tests existants R04 conservés).

## UC5 — Activer / Désactiver

- **Écrans** : détail (UC2 — action dans la barre d'action persistante) et configuration (UC3 — bouton secondaire actuel).
- **Contenu** : état affiché en badge d'en-tête (Actif/Inactif) **séparé de l'action** ; action avec confirmation (modale) ; racine système (STORE/HOME) : pas d'action de désactivation (badge Système explicite).
- **Critères de test** : badge ≠ action dans le DOM ; modale confirm/dismiss existantes (R15 conservé).

## UC6 — Consulter l'arbre

- **Écran** : listing de `locations` — **déjà couvert par G1/G2 + passe visuelle** (arbre récursif, indentation, badges, CTA).
- **Rappel** : actions Voir (`:code`) / Modifier (`:code/config`) groupées ; aucun changement de logique.
- **Critères** : régression 31/31 conservée ; verdict navigateur des 6 parcours G1/G2 **obligatoire avant G4**.

## UC7 — Entry / Exit / Transfer / Inventory (reporté)

- **Écrans** : `entry`, `exit`, `transfers`, `inventory` (+ `counts`).
- **Objectif** : « localisation intégrée naturellement au workflow » (contexte localisation lisible, cohérence badges U7, états C19).
- **Statut** : **chantier séparé** — non démarré dans cette passe. Aucune modification sur ces pages.

## 6. Règles de chantier (verrouillées)

1. **UC1–UC5 : aucune nouvelle règle métier** — consommation stricte de la policy et des endpoints existants.
2. **Aucun champ Code éditable** ; aucun changement de `CreateLocationCommand` ou backend.
3. **i18n** : chaque clé nouvelle ajoutée en `fr` + `ar`, contrôle final zéro clé affichée.
4. **Navigation** : post-création → `/app/stock/locations` (jamais `/app/stock/organization`).
5. **G4 🔒 GELÉ** : ne démarre qu'après verdict 🟢 **explicite** du smoke G1/G2 (les preuves techniques ne constituent pas ce verdict).
6. Chaque lot UC : **tests (spéc page) → build → verdict Chrome réel** avant le lot suivant.

## 7. Ordre d'exécution

```
UC1 (création) → UC2/UC3 (détail + configuration) → UC4 (parent) → UC5 (activer/désactiver)
→ tests + build → verdict navigateur
→ G4 seulement si G1/G2 = 🟢
```