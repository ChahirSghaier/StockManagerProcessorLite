# ADR-003 — Les routes ne déterminent pas les permissions

**Statut :** ACCEPTÉE
**Date :** Juillet 2026
**Moteur :** Sécurité backend-first

## Contexte

Le frontend cache ou masque des fonctionnalités selon le rôle, mais la sécurité des données doit rester côté backend.

## Décision

La sécurité est backend-first. Le frontend peut cacher une fonctionnalité pour l'UX mais ne protège jamais une donnée sensible.

## Règles

- Le frontend peut cacher un bouton ou une page que l'utilisateur ne peut pas utiliser
- Le frontend ne doit jamais supposer qu'un utilisateur ne peut pas accéder à une API
- Le backend valide toujours les permissions, quelle que soit la requête

## Chaîne de sécurité

```
JWT Role → SecurityConfig / @PreAuthorize → Service métier (vérifications logiques)
```

## Justification

Un utilisateur peut toujours contourner le frontend (curl, Postman, navigateur). La sécurité des données repose exclusivement sur le backend.
