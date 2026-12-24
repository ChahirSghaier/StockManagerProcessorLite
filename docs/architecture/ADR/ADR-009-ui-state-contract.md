# ADR-009 — UI State Contract

- **Statut** : Accepté (2026-08-01)
- **Contexte** : Chantier « Stock Module Convergence RC2 », S8.0
- **Décision** : figer le comportement des états UI sur toutes les pages métier

## Problème

L'audit exhaustif S8.0 (53 pages) a révélé : erreurs invisibles (signaux jamais alimentés),
retries inopérants ou absents, états simultanés (skeleton + erreur, erreur + empty),
imports morts (~26 occurrences), conventions mélangées (`*ngIf` multi-zones non exclusif
vs `@if/@else`). Sans contrat, chaque correction en introduit de nouvelles divergences.

## Décision

### Contrat d'états — toute page qui charge des données

```text
loading        → SkeletonListComponent
loaded + error → ErrorStateComponent + (retry) dès que le rechargement est possible
loaded + empty → EmptyStateComponent
loaded + data  → contenu
```

Flux unique exclusif par zone fonctionnelle : `loading → error → empty → data`
(convention Angular : `@if/@else if/@else`).

### Règles normatives (12)

1. `SkeletonListComponent` obligatoire pour les chargements de listes.
2. `ErrorStateComponent` obligatoire pour les erreurs récupérables (pas de banner/`<p>` ad-hoc).
3. `(retry)` obligatoire lorsque le rechargement est possible ; le handler recharge la ressource échouée.
4. `EmptyStateComponent` obligatoire pour les collections vides (remplace les `<p class="muted">` ad-hoc).
5. Aucun import UI mort (ni import TS inutilisé, ni membre de `imports:` jamais référencé).
6. Jamais d'affichage simultané skeleton + erreur + empty.
7. Ordre logique des états identique : loading → error → empty → data.
8. Convention Angular uniforme : `@if/@else if/@else` exclusif par zone fonctionnelle
   (`*ngIf` multi-zones non exclusif interdit ; toléré seulement pour panneaux indépendants exclusifs entre eux).
9. Formulaires d'action : états de soumission propres (`saving`/`submitting`/`submitError`),
   jamais de skeleton artificiel.
10. Aucune condition morte : tout signal `error`/`loading` déclaré doit être alimenté
    (un `error.set` sur chaque chemin d'échec).
11. Chargement atomique : un Store ne fait jamais `loading=false` + `error=...` + `loading=true`
    hors d'une séquence unique ; `loading` s'éteint une seule fois par cycle (dans `next` et dans `error`).
12. `catchError` interdit sans alimenter l'erreur : `catchError(() => of([]))` / `of(EMPTY_PAGE)` / `of(null)`
    doit s'accompagner d'un `error.set(...)` (sauf flux secondaires avec fallback silencieux justifié et documenté).

### Pages de référence (modèles)

`organization-tree.page.ts`, `inventory-session-count.page.ts` — `@if/@else if/@else` exclusif + retry.

### Rôles

- Les composants d'état (`SkeletonListComponent`, `ErrorStateComponent`, `EmptyStateComponent`)
  restent purement visuels ; la logique d'état demeure dans les Stores.
- Les Stores exposent les mêmes signaux : `loading`, `error`, `data` (éventuellement `saving`).
- Toute nouvelle page doit respecter ce contrat avant d'être acceptée (revue = re-audit + `ux:audit`).

## Conséquences

- Corrections par famille de défauts : P1 (erreurs invisibles / retries) → P2 (états simultanés)
  → P3 (états vides) → P4 (nettoyage imports/conditions mortes).
- Mini-audit S8.1 après chaque passe sur les pages concernées, avant la passe suivante.
- Objectif : `ux:audit` 90/90, aucune condition morte, aucune erreur invisible.
