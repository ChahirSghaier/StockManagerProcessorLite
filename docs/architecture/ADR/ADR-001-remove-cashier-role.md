# ADR-001 — Suppression du rôle CAISSIER

**Statut :** ACCEPTÉE
**Date :** Juillet 2026
**Moteur :** Simplification du modèle produit

## Contexte

L'application supportait 3 rôles : ADMIN, AGENT, CAISSIER.
Le rôle CAISSIER était géré côté backend (JWT, SecurityConfig, controllers) mais inexistant côté frontend (pas de type SmpRole, pas de guards, pas de navigation). Cette asymétrie créait une dette technique sans valeur métier.

## Décision

CAISSIER est supprimé du modèle produit. Le workflow caisse est porté par AGENT.

## Modèle officiel

- ADMIN — administration complète, configuration, supervision
- AGENT — vente, encaissement, session caisse, consultation stock

## Impact backend

- `UserRole.java` : supprimer CAISSIER
- `SecurityConfig.java` : supprimer les règles CAISSIER
- `JwtAuthenticationFilter.java` : nettoyer
- Controllers avec `@PreAuthorize` CAISSIER : migrer vers AGENT
- `FactureController.isScopedInvoiceReader()` : CAISSIER → AGENT
- `PosSessionValidator` : CAISSIER → AGENT
- Tests : supprimer ou migrer

## Impact frontend

- `SmpRole` dans `smp.types.ts` et le type généré : ADMIN | AGENT
- Navigation, guards : déjà compatibles (aucun changement)

## Implementation policy

- Seuls ADMIN et AGENT sont des rôles actifs pour la création de compte, l'authentification et l'autorisation.
- Les anciennes lignes `CAISSIER` en base sont conservées pour préserver les liens historiques; aucun compte n'est supprimé ni converti automatiquement.
- Les comptes historiques ne peuvent plus se connecter. Un administrateur peut explicitement les reclasser en Agent ou les désactiver.
- La caisse, les sessions et le POS restent des fonctions métier; ils ne constituent pas un rôle utilisateur distinct.

## Justification

Réduire la complexité produit, frontend et sécurité. Deux expériences utilisateur suffisent pour RC-1. Un commerçant + ses employés (AGENT) plutôt qu'un ERP avec trop de profils.
