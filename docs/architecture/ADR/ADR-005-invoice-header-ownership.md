# ADR-005 — Invoice Header Ownership

**Statut :** ACCEPTÉE
**Date :** Juillet 2026
**Moteur :** Protection de l'architecture de la page Facture après extraction du header

## Contexte

La page Facture est la page la plus critique de SMP Lite. Après les extractions successives (PaymentSummary RC1.1.1, InvoiceHeader RC1.1.2), le header devient un composant autonome. Sans règles claires, il risque de se re-dégrader en accumulant des responsabilités qui ne lui appartiennent pas.

## Décision

Le header de la page Facture est strictement limité à l'identité de la facture. Il ne contient aucune logique de paiement, de grille de lignes, ou de recherche produit.

## Règles

1. **Le header ne contient jamais la grille des lignes.**
   - Les lignes appartiennent à la zone `active-workspace > lines-panel`
   - Aucune référence aux lignes dans le template ou le modèle du header

2. **Le header ne contient jamais les actions d'encaissement.**
   - Les boutons "Valider le paiement", "Paiement exact", "Mode de paiement" sont dans `PaymentSummaryComponent`
   - Le header peut afficher le mode de paiement courant (lecture seule), mais pas le modifier

3. **Le header affiche uniquement l'identité de la facture :**
   - Numéro de facture
   - Statut (Brouillon, En attente, Payée, Partielle)
   - Client
   - Date
   - Mode de paiement (lecture seule)
   - Total à payer

4. **Les actions métier de paiement appartiennent exclusivement au `PaymentSummaryComponent`.**
   - `InvoiceHeaderComponent` n'émet pas d'événements de paiement
   - `InvoiceHeaderComponent` n'importe pas et n'utilise pas le `InvoiceFacade`

5. **Les composants de recherche produit et les lignes de facture ne dépendent jamais du header.**
   - `ProductBusinessSearchComponent` et `InvoiceBusinessItemComponent` n'ont pas de dépendance vers `InvoiceHeaderComponent`
   - Le header peut être testé, modifié ou supprimé sans impacter la zone de saisie des lignes

6. **Le header suit le Design System :**
   - Utilise `app-page-header` pour le titre + actions globales de la page
   - Utilise `app-smp-field` pour les champs éditables
   - Les cards métier utilisent les tokens `--smp-*` sans dégradés ni ombres fortes

## Justification

- Éviter la regression vers un header "poubelle" qui accumule des fonctionnalités non liées
- Permettre l'extraction future de sous-composants (CustomerSelector, InvoiceStatusBadge, etc.) sans impact sur le périmètre
- Garantir que la page Facture reste organisée en blocs métier clairs (Header → Lignes → Paiement → Reçu)
- Aligner avec ADR-004 : chaque domaine possède un propriétaire fonctionnel

## Conséquences

- Toute nouvelle fonctionnalité dans la zone haute de la page Facture doit justifier son appartenance au header
- Les non-conformités seront détectées en revue de code et refusées
- Les tests du header sont allégés car le composant reste présentatif (pas de logique métier)
