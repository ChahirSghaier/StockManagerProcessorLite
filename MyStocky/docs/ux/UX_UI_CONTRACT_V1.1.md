# Contrat UX/UI v1.1 — Composite Keys & Forms

- **Statut** : **PROPOSÉ** (à valider avant ouverture du Lot A).
- **Basé sur** : `UX_RECON_v1_1.md` (validée — 1 P0, 12 P1, 25 P2, 15 P3, 53 constats R-01→R-53) et le verdict de validation du périmètre.
- **Chantier indépendant** : le freeze UX/UI v1.0 (`2e76f6e`, CLOSED) n'est **pas rouvert**. Ce chantier couvre les écarts P2/P3 reportés (R-34) **en tant que nouveaux constats v1.1**, pas en amendement v1.0.
- **Périmètre** : frontend `MyStocky` uniquement. Backend = source de vérité. **S11.4/S11.4-J verrouillés** — aucune modification backend, aucune formule financière nouvelle.
- **Ordre d'exécution verrouillé** : `A → B → C → D → E → F → G`. Chaque lot = RECON ciblée → décision → code minimal → tests → RECON post-lot → commit ciblé.

---

## 1. Principes absolus (non négociables)

**P-A1 — Aucune mutation silencieuse** : tout échec est visible (message exploitable), tout succès est confirmé (toast / message inline). Aucun `catchError(() => of(false))` sans affichage, aucun `submit` qui ferme une modale sans verdict.

**P-A2 — Aucune valeur technique brute quand une représentation métier existe** : codes d'emplacement, enums, clés i18n, types techniques ne sont jamais affichés tels quels à l'utilisateur.

**P-A3 — Backend = autorité** (hérité C5/C6 v1.0) : le frontend prévient, explique et verrouille — il n'autorise jamais au-delà du backend. La contrainte est vérifiée **avant le submit ET au submit** (CK5) ; le 4xx n'est jamais un parcours UX prévu.

**P-A4 — Discipline de lot** : un lot ne corrige que ses constats. Aucune correction opportuniste hors périmètre du lot (hérité freeze v1.0).

---

## 2. Principes de conception

### CK — Clés composées & représentation hiérarchique

- **CK1** : un code seul n'est jamais l'identité visuelle d'un emplacement. L'UI présente un **chemin lisible** (ex. « Magasin principal › Étage 1 › Rayon A »), le code technique en secondaire. Couvre une partie de R-05, R-19, R-49, R-50.
- **CK2** : toute sélection d'emplacement utilise **le même composant hiérarchique** (pas de `locationCode` libre ni de placeholder `DEFAULT`). Le composant connaît : emplacement, parent, enfants, chemin, statut actif/inactif, contexte courant, éventuellement stock disponible.
- **CK3** : une clé composée est une **structure, pas une string**. La profondeur de l'arbre n'est jamais artificiellement limitée à 2 niveaux (rendu complet, pas seulement `node.children`).
- **CK4** : un formulaire **explique pourquoi** une valeur est invalide (« Emplacement incompatible — cet emplacement n'existe pas dans le contexte actif »), jamais « Erreur de saisie » seul.
- **CK5** : les contraintes métier sont vérifiées **avant le submit et au submit** (frontend prévient, backend reste l'autorité).
- **CK6** : le **contexte courant** (emplacement actif) est toujours visible là où l'on opère : « où suis-je en train de créer/modifier cet objet ? » — affiché dans le formulaire (et/ou shell), cohérent avec la pastille du shell (C11 v1.0).

### F — Formulaires

- **F1** : hiérarchie des champs en sections titrées / étapes de wizard logiques ; ordre et regroupement cohérents d'un écran à l'autre.
- **F2** : champs obligatoires marqués **une seule fois** (badge `[required]` du composant) — pas de double astérisque, pas de « requis fantôme » (SKU).
- **F3** : valeurs par défaut explicites et valides (jamais source d'incohérence : unités, TVA, emplacement).
- **F4** : validation au champ (blur/change) **et** au submit ; toute validation native repose sur une vraie balise `<form>` ou un contrôle équivalent — interdiction des attributs `required/min/max` inertes.
- **F5** : dépendances entre champs gérées : recalcul en direct, désactivation, message de dépendance (ex. unité → stock affiché, emplacement → stock).
- **F6** : prévention des saisies incohérentes : sélecteurs plutôt que texte libre (unités, emplacements), bornes actives, contrôles croisés (prix vente ≥ prix achat, quantité ≤ stock, pas de sur-réservation, pas de compté négatif).
- **F7** : unités de mesure : **sélecteur sur un référentiel unique cohérent** (`STOCK_UNITS`) — jamais de texte libre ; référentiel vérifié complet (aucune valeur proposée en UI absente du référentiel — R-13).
- **F8** : chaque étape d'un wizard est validée avant navigation ; résumé final complet et véridique.

### E — Erreurs & feedback

- **E1** : erreur au **niveau du champ** quand possible (pattern `app-smp-field [error]` — généralisé depuis login), erreur globale en second recours.
- **E2** : le message **explique le motif** métier (i18n), jamais brut (`String(err)` interdit), jamais générique sans le détail du store (`parseError` lu et affiché).
- **E3** : erreurs backend **mappées sur le champ** via `body?.field` quand disponible ; sinon global mais avec le message réel.
- **E4** : tout retry est un **rechargement**, jamais une re-soumission de mutation (corrige R-18).
- **E5** : feedback de succès systématique après mutation (P-A1).
- **E6** : aucune erreur trompeuse : l'état affiché correspond à la source de l'erreur (action vs chargement).

### D — Droits ADMIN/AGENT

- **D1** : toute action non offerte au rôle courant est **absente de l'UI** (jamais cliquable puis 403) — hérité C4 v1.0.
- **D2** : routes à mutation gardées par `roleGuard` ; échec = retour **explicite** `forbidden` (hérité C10/C12 v1.0).
- **D3** : mêmes formulaires lorsque le métier est identique, mais champs/actions réellement adaptés au rôle.
- **D4** : rôle absent/nul ⇒ traité comme **non autorisé** (jamais de défaut à `'ADMIN'`).

### S — États d'écran

- **S1** : `loading` = skeleton (jamais spinner seul plein écran).
- **S2** : `error` = bannière + retry (reload uniquement).
- **S3** : `empty` = message i18n + action primaire si pertinente.
- **S4** : lecture seule vs édition **visuellement distincts**.
- **S5** : sauvegarde en cours : bouton `[loading]` + libellé « Enregistrement… » (pattern existant).
- **S6** : données indisponibles (id manquant, objet introuvable) = **état explicite, jamais page blanche** (corrige R-32).

### R — Responsive / densité / accessibilité

- **R1** : formulaires lisibles en 1 colonne mobile, sans multiplier les écrans inutilement ; densité maîtrisée (sections dès ~8 champs).
- **R2** : flux clavier et scan cohérents : Entrée valide, scan → ligne suivante dans les tables.
- **R3** : tout texte UI passe par i18n (3 locales) — aucun texte brut.
- **R4** : aria-labels i18n, focus visible, contrastes conformes.

---

## 3. Garde-fou financier — TVA / prix (R-07, R-08)

**Avant toute modification de R-07/R-08 (lot D) :**

1. **RECON ciblée du formulaire produit** : `prix achat → unité → TVA → prix vente → marge → payload` (création, config prix, détail) ;
2. **vérification de la sémantique réelle verrouillée par S11.4/A3** (HT/TTC, `tvaInclusePrixAchat`, taux) ;
3. si la RECON révèle une convention contradictoire non tranchée : **R-07/R-08 sortis du périmètre v1.1** avec justification documentée (chantier financier dédié), sans implémentation.

Ce chantier améliore les **labels** (« HT », « TTC », « taux TVA ») et la **validation** — il ne réinvente **aucune formule financière** (P-A3).

---

## 4. Découpage en lots (ordre verrouillé A → G)

| Lot | Priorité | Constats | Objectif |
|-----|---------:|----------|----------|
| **A — P0 sécurité/feedback** | 🔴 P0 | R-01 | Aucun échec silencieux (receiving : submit/approve/cancel) |
| **B — i18n & messages** | 🔴 P1 | R-02, R-03, R-25, R-36 | Clés FR complètes (wizard, location_config, archive_conflict), messages exploitables (jamais génériques/bruts) |
| **C — Composite Keys / Location UX** | 🔴 P1 | R-04, R-05, R-06, R-10, R-19, R-27, R-49, R-50 | Chemins visuels (CK1), sélection hiérarchique unique (CK2/CK3), contexte affiché (CK6), rôle arbre |
| **D — Formulaires & validation métier** | 🔴 P1/P2 | R-07, R-08, R-09, R-11, R-12, R-13, R-14, R-21, R-24, R-26, R-28, R-29, R-30 | Validation explicite (F1-F8), erreurs par champ (E1-E3), prévention des saisies incohérentes (F6/F7) |
| **E — Actions / états / feedback** | 🟠 P2 | R-15, R-16, R-17, R-18, R-20, R-22, R-23, R-31, R-32, R-35, R-38 | Confirmations destructives, retry = reload, feedback de succès, états S1-S6 |
| **F — ADMIN / AGENT** | 🟠 P2 | R-33, R-34, R-48 | Actions/écrans conformes aux droits (D1-D4) — inclut la dette freeze v1.0 (guards settings, resetSetup) |
| **G — P3 / polish** | 🟢 P3 | R-37, R-39, R-40, R-41, R-42, R-43, R-44, R-45, R-46, R-47, R-51, R-52, R-53 | Nettoyage : flux clavier/scan, textes en dur restants, code mort, cosmétique |

**Arbitrages d'affectation** (chevauchements des plages) :

| Constat | Affecté à | Justification |
|---------|-----------|---------------|
| R-06 | C (masquage « + » AGENT) | F couvre uniquement les gardes de route si besoin résiduel |
| R-13 (unité « metre », P1) | D | Problème de référentiel de formulaire, priorité P1 — retiré de G |
| R-48 | F | Faille de droits (défaut ADMIN) |
| R-49, R-50 | C | Représentation hiérarchique (CK1/CK3) — retirés de G |
| R-16 | E | Archivage avec enfants = action dangereuse + confirmation |

---

## 5. Tests obligatoires par lot

1. **Unitaires** : validation des formulaires du lot (cas valide/invalide par champ, dépendances, croisements prix/quantité/unités) ; conditions d'affichage par rôle.
2. **Composants** : erreur au champ (pattern `app-smp-field [error]`), modales de confirmation (contenu avec conséquence), états loading/empty/error/unavailable, feedback de succès.
3. **Routes** : URL directe par rôle (accept/forbidden explicite) pour les écrans mutés par le lot.
4. **i18n** : clés du lot présentes dans les 3 locales (FR/EN/AR), aucune clé brute résiduelle sur les écrans du lot.
5. **Régression** : suite complète **223/223** + `npm run build` OK après chaque lot ; aucune régression S11.3 ; aucun changement backend.

## 6. Critères de fermeture (freeze v1.1)

- P0 = **0**, P1 = **0**.
- 223/223 tests, build OK, aucune régression S11.3, backend inchangé.
- Les 8 thèmes du périmètre (clés composées, formulaires, erreurs, états, actions, contexte, responsive, ADMIN/AGENT) rejoués sur les écrans des lots A-F.
- Les écarts résiduels P2/P3 non traités sont **documentés** (report en v1.2) — jamais corrigés hors lot.

## 7. Hors périmètre (dettes v1.0 et au-delà, non traitées ici)

- Harmonisation Design System (double système de boutons — convention v1.0, R-53 documenté).
- Accordéon sidebar, notifications, menu utilisateur (hors périmètre v1.0 conservé).
- Toute formule financière nouvelle ou convention TVA/prix non tranchée (garde-fou §3).
- Backend, S11.4/S11.4-J, API.

---

## Verdict requis

Ce contrat v1.1 est **proposé** : après ta validation, il devient verrouillable et l'implémentation commence par le **Lot A (P0, R-01)**. Toute divergence signalée par les tests sera traitée comme anomalie de contrat (amendement documenté), pas comme contournement d'implémentation. Aucune modification du dépôt avant validation du contrat.
