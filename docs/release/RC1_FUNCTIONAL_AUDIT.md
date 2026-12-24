# Audit Fonctionnel RC1 — SMP Lite 1.0

> Date d'audit : 2026-07-31
> Cible : backend `MyStocky-1.0.0-rc1.jar` (port 8099, SQLite `smplite.db`)
> Statut : **PASS — 81/81 contrôles verts**

---

## 1. Méthodologie

Audit de comportement par script probe (`probe-audit.ps1`) exécuté contre l'API réelle
(jar package, serveur live, JWT réel, base SQLite) — et non contre un environnement de test.

- Authentification réelle : `POST /api/auth/login` (admin / JWT Bearer + `X-Machine-Id`)
- Contrats alignés sur le frontend Angular (verb HTTP, payloads, chemins réels)
- Données créées avec des suffixes uniques par run (catégories, produits, clients, factures)
- États attendus acceptés par famille : `2xx`/`404` selon l'endpoint
- Les défauts remontés ont été corrigés dans le backend puis re-audités jusqu'au vert

## 2. Résultat global

| Run | PASS | FAIL | Commentaire |
|-----|------|------|-------------|
| 3 | ~60 | 6 | 2 défauts réels + 4 artefacts de sonde |
| 4 | 72 | 4 | Défaut réel `operationType` aligné sur le contrat frontend (`IN`) |
| 5 | 62 | 5 | Problème d'unicité des noms (artefact de sonde, corrigé) |
| 6 | 76 | 5 | Lazy-loading exposé par la matérialisation de MAGASIN |
| 7 | 77 | 4 | Défaut réel analytics (index projection) + 415 manquant |
| **8** | **81** | **0** | **VERT** |

## 3. Couverture fonctionnelle (16 sections)

| Section | Contrôles clés | Résultat |
|---------|----------------|----------|
| Dashboard | KPI, tendances, dead-stock, product-health, recommendations | PASS |
| Catégories | CRUD complet, suppression avec produits → 409 (by design) | PASS |
| Produits | CRUD, recherche/filtres, pricing PATCH, statut | PASS |
| Clients | CRUD, codes uniques | PASS |
| Fournisseurs | CRUD | PASS |
| Services | CRUD, exécution | PASS |
| Promotions | CRUD | PASS |
| Factures | Création avec localisation, listing, recherche, paiement, reçu PDF (POST JSON) | PASS |
| Inventaire | Sessions, comptage | PASS |
| Stock | Entrées (`IN`/`INITIALIZATION`), sorties, balances par produit/localisation, summary, per-location | PASS |
| Transferts | Ordres source/destination réels (MAGASIN → RESERVE) | PASS |
| Réservations | Cycle réservation | PASS |
| Retours | Flux retour | PASS |
| Audit | Journal d'audit | PASS |
| Notifications | File d'envoi (14 notifications, 0 échec) | PASS |
| Utilisateurs admin / POS / CRM / Consistency | Cycle utilisateur (création, suspension, réactivation), consistency dry-run | PASS |

## 4. Défauts réels corrigés

| # | Endpoint | Cause racine | Correctif |
|---|----------|--------------|-----------|
| 1 | `GET /api/produits/{id}/pricing` | 405 non mappé → 500 | Mapping `HttpRequestMethodNotSupportedException` → 405 |
| 2 | Dashboard dead-stock / product-health / recommendations | `buildStockByProduct` lisait `row[2]` (commercialUnit) au lieu de `row[3]` (total) — masqué tant que les balances avaient `location_id` NULL | Index corrigé |
| 3 | Balances, mouvements récents, consistency dry-run | `LazyInitializationException` hors session (localisations réelles désormais matérialisées) | `@Transactional(readOnly = true)` + DTO `StockBalanceEntryResponse` |
| 4 | Création de facture sans localisation | Résolveur levait 404 au lieu de matérialiser la racine `MAGASIN` | Matérialisation paresseuse + normalisation legacy |
| 5 | `POST /api/export/factures/{id}/receipt` (mauvais Content-Type) | 415 non mappé → 500 | Mapping `HttpMediaTypeNotSupportedException` → 415 |
| 6 | Reçu PDF | Sonde envoyait GET / form-urlencoded au lieu du contrat frontend (`POST` JSON `{includeQr}`) | Alignement probe sur `invoice.repository.ts` |

## 5. État des validations croisées

| Domaine | État |
|---------|------|
| Audit fonctionnel (16 sections) | PASS — 81/81 |
| Tests backend | 872 tests, 0 failure, 0 error |
| Tests frontend | 158 tests verts (validé en amont) |
| Architecture A5 | 0 violation |
| Smoke test | PASS |
| Packaging RC1 | PASS |

## 6. Conclusion

Le backend livré en RC1 présente un comportement conforme au contrat frontend sur l'ensemble
des 16 sections auditées. Les 5 défauts réels découverts (lazy-loading, index de projection,
mapping 405/415, matérialisation de localisation) ont été corrigés, testés (872 verts) et
re-validés par l'audit live. Aucun défaut résiduel connu.
