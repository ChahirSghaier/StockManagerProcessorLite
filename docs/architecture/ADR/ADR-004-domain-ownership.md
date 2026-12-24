# ADR-004 — Chaque domaine possède un propriétaire fonctionnel

**Statut :** ACCEPTÉE
**Date :** Juillet 2026
**Moteur :** Cohérence et maintenabilité du code

## Contexte

Certaines pages mélangeaient les responsabilités de plusieurs domaines (ex: facture gérant aussi du stock).

## Décision

Chaque domaine métier est une unité autonome avec des frontières claires.

## Domaines

- **VENTE** : Facture, Paiement, Retour, Session caisse
- **CATALOGUE** : Produit, Service, Prix, Catégorie
- **STOCK** : Emplacement, Mouvement, Inventaire
- **CLIENTÈLE** : Client, CRM
- **ADMINISTRATION** : Utilisateur, Société, Licence, Périphériques
- **PILOTAGE** : Dashboard, Rapport, Promotion
- **COMMUNICATION** : Notification, Intent, File d'attente

## Règles

- Une page ne doit pas mélanger les responsabilités de deux domaines
- Une fonctionnalité appartient à un seul domaine
- Les routes, composants et services suivent la même arborescence que les domaines

## Justification

Éviter les pages hybrides et les services qui mélangent les responsabilités. Facilite la maintenance, les tests et l'évolution.
