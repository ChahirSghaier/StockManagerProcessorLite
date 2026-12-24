# ADR-002 — Toute fonctionnalité visible doit avoir un parcours complet

**Statut :** ACCEPTÉE
**Date :** Juillet 2026
**Moteur :** Cohérence de l'expérience utilisateur

## Contexte

Des fonctionnalités étaient exposées dans la navigation sans avoir un parcours complet (ex: Stock pointant vers une redirection, pages vides sans actions).

## Décision

Une fonctionnalité ne doit apparaître dans le menu que si son parcours complet est validé :

```
Route → Page → Actions principales → Gestion erreurs/loading/empty → Permissions
```

## Règles

- Une entrée de menu ne doit pas rediriger vers une autre page sans explication
- Une page de fonctionnalité doit avoir au moins : un état chargement, un état vide, un état erreur, et les actions principales
- Les "trous fonctionnels" sont interdits en navigation

## Justification

Éviter les clics sans résultat. La navigation doit refléter l'état réel du produit, pas une intention de développement futur.
