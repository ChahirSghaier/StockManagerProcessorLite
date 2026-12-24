# ADR-010 — Contrat devise, fiscalité et prix

- **Statut** : Contrat métier approuvé, D2 amendé le 2026-10-09 — preuve technique de précision en attente; intégration opérationnelle non autorisée par cet ADR
- **Date** : 2026-10-02
- **Contexte** : S19.x — Unités & Pricing
- **Périmètre** : contrat monétaire/fiscal entre configuration société, produits, ventes et factures
- **Hors périmètre** : changements S16/S17, stock, conversion d'unités, paiements, migration de données et implémentation applicative

## Résumé du contrat cible retenu

1. La devise opérationnelle est celle de la société. Les prix produit et packaging sont exprimés dans cette devise; un produit ne choisit pas une devise indépendante.
2. **D2 amendé le 2026-10-09** : `prixAchat` est le prix d'achat HT de référence pour l'administrateur; l'agent consulte un TTC calculé depuis ce HT et le taux d'achat applicable. `prixVente` est TTC pour l'administrateur et l'agent. Les tarifs unitaires suivent la base de leur famille : achat HT, vente TTC. Les anciennes bases inconnues restent `LEGACY_UNKNOWN` jusqu'à qualification explicite.
3. Le profil fiscal actif et le `taxCode` déterminent la taxe d'une ligne. `CompanySettings.vatRate` est seulement une valeur par défaut de configuration, jamais la source fiscale d'une ligne déjà définie.
4. `NULL` signifie « prix non configuré » et reste distinct de `0`, qui est un prix configuré explicitement.
5. L'échelle vient des métadonnées de devise; TN/TND utilise 3 décimales et `HALF_UP` aux frontières monétaires définies. Les règles fiscales/comptables viennent de la juridiction active; l'incrément d'encaissement reste distinct et dépend du moyen de paiement. La preuve round-trip de précision reste à exécuter.
6. Aucune règle bloquante globale `prixVente > prixAchat` n'est appliquée. Une marge négative peut être signalée, sans bloquer la vente; la marge se mesure en Net HT moins coût HT selon la politique de coût définie par S20.

Ces éléments décrivent le **contrat cible approuvé**, pas le comportement actuel complet. Aucun champ n'est supprimé, aucune valeur historique n'est convertie et aucun contrat API n'est modifié par ce document.

## Pourquoi un contrat est nécessaire

L'audit statique montre plusieurs représentations coexistantes : devise société, devise produit, devise de facture, taux TVA de société, profil fiscal, `taxCode`, prix bruts et champs HT/TTC dérivés. Certaines frontières acceptent des valeurs différentes ou calculent des sorties sur des bases différentes. Un changement isolé du formatteur ou du formulaire ne peut pas résoudre cette ambiguïté sans risque de réinterpréter des données existantes.

## État actuel observé — API et données

| Frontière | Contrat actuellement exposé | Observation et compatibilité à préserver |
|---|---|---|
| Setup société | `POST /api/setup/company`, `SetupCompanyRequest`: `country`, `fiscalCountry`, `currency`, `vatRate` | `SetupBootstrapService` résout devise et taux par défaut depuis `FiscalLocalization` et son profil actif. Les valeurs `currency` et `vatRate` de la requête ne pilotent pas les valeurs persistées. `fiscalCountry` est préféré à `country`, ce dernier étant un fallback de migration. Ne pas changer silencieusement cette sémantique dans un déploiement mixte frontend/backend. |
| Société Admin | `GET/PUT /api/admin/company`, `AdminCompanyRequest`: `currency`, `vatRate` | `CompanyService` accepte une devise du `CurrencyRegistry` et stocke le taux tel que fourni après validation 0–100. Le test `CompanyServiceCurrencyTest` permet une devise EUR avec une juridiction fiscale TN : devise et pays fiscal sont donc déjà deux dimensions distinctes. |
| Unités monétaires société | `CompanySettingsJpa`: `currency`, `currencyDecimals`, `vatRate: Double`, `country`, `fiscalCountry` | `SetupBootstrapService` stocke par exemple le taux du profil sous forme fractionnaire (`0.19`), tandis que l'édition Admin accepte une valeur en points de pourcentage (`19`) et l'enregistre directement. L'unité historique de `vatRate` n'est donc pas uniforme. Le schéma physique/migrations n'a pas été audité dans cette phase. |
| Fiscalité | `FiscalLocalizationRegistry`, `TaxProfile`, `TaxCode`, `TaxApplicationService` | Le moteur de taxe de facture résout le profil de la juridiction fiscale de la société, puis le `taxCode` du produit ou la taxe par défaut du profil. `CompanySettings.vatRate` n'est pas la source de taux appliquée à chaque ligne. TN est activée avec les codes 19 %, 13 %, 7 % et exonération 0 %; plusieurs juridictions visibles côté frontend sont `PLANNED` ou non activées côté backend. |
| Création/édition produit | `POST/PUT /api/produits`, `CreateProduitRequest.pricingInfo` (`prixAchat`, `prixVente`, `devise`, `tvaInclusePrixAchat`, `tvaApplicable`, `tauxTva`) et `taxCode` | Le bloc `prix` est obligatoire. `ProductJpa` contient `prixAchat`, `prixVente`, `tauxTva`, `taxCode`, `devise`; les deux prix sont des `BigDecimal` sans contrainte `nullable=false` dans l'entité. `PricingService.initPricing` convertit actuellement un `prixAchat` absent en zéro, mais conserve un `prixVente` absent. La nullabilité réelle de la base doit être confirmée sur le schéma/migrations avant toute migration. |
| Modification pricing | `PATCH /api/produits/{id}/pricing`, `PricingInfoRequest` | Dans `updatePricing`, `prixVente == null` conserve la valeur actuelle; `prixAchat == null` conserve la valeur actuelle si présente, sinon devient zéro. `tvaInclusePrixAchat` peut rendre la requête considérée comme non vide mais n'est pas appliqué à la mise à jour. Ne pas assimiler `PATCH null` à un effacement : le contrat actuel ne fournit pas de commande non ambiguë pour effacer un prix. |
| Réponse pricing produit | `ProduitResponse.pricing` / `PricingInfoResponse` | La réponse contient simultanément `prixAchat`, `prixAchatHt`, `prixVente`, `prixVenteTaxe`, `tvaInclusePrixAchat`, `tvaApplicable`, `tauxTva`, `taxCode` et `devise`. `ProduitMapper` appelle `PricingDomainService.compute(..., false, ...)` pour l'inclusion de TVA à l'achat. Ce calcul restitue le prix brut comme achat HT et ajoute la taxe au prix de vente brut. Le frontend, lui, traite `prixVente` comme TTC. Ces champs dérivés ne sont donc pas un contrat de prix TTC cohérent aujourd'hui. |
| POS / lignes de facture | Stratégies de facturation envoient `prixTtcSaisi: true`; `TaxApplicationService` sait traiter prix TTC ou HT | Le chemin POS marque les prix comme TTC. La taxe appliquée à la ligne provient du code fiscal/profil. Ne pas modifier ce comportement avec l'ADR; le cas POS sert de contrat existant à préserver pendant une évolution versionnée. |
| Création de facture | `CreateFactureRequest` porte `montantHT`, `tva`, `montantTTC`, mais pas `currencyCode` | `InvoiceWriteService` complète la devise de facture absente depuis la configuration société, puis renseigne la même devise sur les lignes, paiements et retours qui n'en ont pas. Les pièces déjà persistées doivent garder leur devise et leurs montants historiques comme snapshots; un changement de devise société ne doit pas les réécrire. |
| Registre devise/arrondi | `CurrencyRegistry` et `RoundingPolicy.fromCurrency` | Le registre définit notamment code, décimales et incrément (TND: 3 décimales/0,001; EUR: 2/0,01). Des chemins de pricing/facture ont toutefois des défauts TND et des échelles fixes. Le scale d'affichage, la précision de calcul et l'arrondi cash doivent rester des notions distinctes. |

## Audit de la base locale configurée — lecture seule

Source examinée : `MyStocky_backend/smplite.db`, fichier désigné par l'URL SQLite de `MyStocky_backend/src/main/resources/application.properties`. Connexion ouverte avec `mode=ro` et `PRAGMA query_only=ON`; le processus backend actif n'a pas été identifié, donc ces résultats décrivent le fichier local configuré, pas une preuve que c'est la base d'un serveur actuellement en cours d'exécution.

| Domaine | Résultat observé | Portée / limite |
|---|---|---|
| Version du schéma | `database_version = 22` | Aucun runner ni démarrage backend exécuté pendant l'audit. |
| Société | 1 configuration : TND, `currency_decimals = NULL`, `vat_rate = 19.0`, pays et pays fiscal TN | Le registre connaît les décimales TND, mais le champ de configuration société est nul. Cette ligne ne révèle pas les anciennes valeurs ni l'unité utilisée par d'autres installations. |
| Produits | 8; achat : 8 positifs, 0 nuls, 0 zéro; vente : 8 positifs, 0 nuls, 0 zéro; devise TND pour les 8 | Cet échantillon ne permet pas de valider le round-trip live de `NULL` ou `0`, ni la divergence de devise éventuelle sur d'autres bases. |
| Fiscalité produit | 6 `TVA_19` avec `taux_tva = 0.19`; 2 `EXO_0` avec taux `0` | Cohérent avec les codes connus; aucune autre valeur observée dans ce fichier. |
| Table legacy `product_pricing` | 0 lignes, alors que `products` en contient 8 | Les services analytiques `DailyFactService` et `ProductAnalyticsQueryService` lisent encore `ProductPricingJpa`. Il existe donc deux emplacements de prix dans le schéma/code; ce fichier ne démontre aucune donnée de rapprochement et n'autorise pas à supprimer ou recopier la table. |
| Packaging | 8 lignes `product_units`, 0 règle dans `unit_conversion_rules` | Aucun round-trip de facteurs de packaging ne peut être démontré avec ces données locales. |
| Factures | 28, toutes en TND; `tax_summary_json` non nul pour les 28 | La devise observée est uniforme dans ce fichier uniquement. |
| Lignes de facture | 31; currency, tax code/rate, inclusion de taxe et total TTC renseignés sur les 31; les 31 portent `tax_included_in_price = 1` | Snapshots complets sur cet échantillon; ne pas les recalculer lors d'une évolution. |
| Précision observée | Aucun prix produit ne dépasse 2 décimales dans les données actuelles; 26/28 montants HT de facture et 1/28 montants TTC ont plus de 2 décimales | `products.prix_achat/prix_vente` sont déclarés `numeric(38,2)`, alors que TND a 3 décimales. SQLite n'applique pas nécessairement la précision déclarée comme une contrainte; le résultat signale néanmoins un contrat de schéma à vérifier et ne prouve pas une troncature effective. Les montants d'en-tête facture sont déclarés `float`, tandis que plusieurs snapshots de ligne sont `decimal(19,4)`. |
| Achats | 0 bon de commande dans ce fichier | Pas de preuve locale sur les prix d'achat ou devises d'achats réels. |

### Historique des migrations pertinent

- `V3_LegacySchemaCleanupMigration` remplit historiquement `product_pricing.prix_achat` depuis `prix_achat_ht` lorsque la destination est `NULL` **ou `0`**, et `prix_vente` depuis `prix_vente_taxe` lorsque la destination est `NULL` **ou `0`**, puis supprime les colonnes sources. Pour les bases ayant traversé cette migration, l'état actuel seul peut ne plus permettre de distinguer un zéro volontaire d'une valeur remplacée pendant ce backfill. Le fichier local actuel n'a aucune ligne dans cette table, mais cela ne qualifie pas les autres installations.
- `V9_PurchaseCurrencyMigration` attribue aux anciens `purchase_orders` sans devise la devise courante société (ou TND) sans conversion documentée des montants. Une devise ainsi remplie ne prouve pas nécessairement la devise dans laquelle le prix historique avait été saisi. Le fichier local contient actuellement zéro bon de commande.
- `V18_ProductTaxCodeMigration` déduit `tax_code` depuis quelques taux connus et laisse les taux inconnus ou absents sans code. Sur le fichier local, les 8 produits observés correspondent aux deux codes ci-dessus.

Ces constats rendent obligatoire un audit par installation et une sauvegarde avant toute future migration. Ils ne justifient aucune correction automatique de la base locale.

### Conséquence de compatibilité

`Company.currency`, `Product.devise` et `Invoice.currencyCode` ne sont pas interchangeables. L'API actuelle permet déjà qu'ils divergent; l'affectation d'une devise société à une nouvelle facture ne convertit pas les nombres du produit. Les données existantes ne doivent donc jamais être « corrigées » en changeant seulement un code devise.

## Décisions retenues

### D1 — Devise opérationnelle — APPROUVÉE

`CompanySettings.currency` est la devise opérationnelle des nouveaux prix et opérations de la société. `fiscalCountry` demeure l'autorité de juridiction pour les taxes et règles fiscales. Une paire juridiction/devise n'est utilisable que si le backend la déclare explicitement supportée; une valeur connue par `CurrencyRegistry` ne suffit pas à prouver cette compatibilité. Matrice initiale : TN/TND active; TN/EUR, TN/USD et toute autre paire inactive par défaut. Une activation future est une décision de configuration explicite. Il n'y a aucun FX implicite. Les prix d'unités commerciales héritent de la devise société. `Product.devise` est conservé temporairement pour compatibilité, sans autorité sur les nouvelles opérations.

Une simple mutation du code devise sur une société qui porte des montants existants est interdite : elle relabelliserait les montants sans les convertir. Toute conversion future est une opération distincte, explicite et auditée qui conserve au minimum la devise et le montant d'origine, la devise cible, le taux, la date, la règle d'arrondi et le montant converti. Aucun FX automatique n'est inclus dans le changement de devise société.

### D2 — Sémantique des prix — APPROUVÉE, AMENDÉE LE 2026-10-09

- **Achat** : le montant HT est la référence administrateur. Le prix TTC présenté à l'agent est calculé à partir de ce HT et du taux de TVA d'achat applicable. Le calcul de présentation ne modifie jamais le montant HT de référence.
- **Vente** : le montant TTC est la référence pour l'administrateur et l'agent; le tarif TTC de l'unité de base demeure la source de vérité de cette unité.
- **Tarifs unitaires** : les tarifs d'achat suivent la base HT de la famille achat; les tarifs de vente suivent la base TTC de la famille vente. Aucun facteur de packaging ne crée un tarif et aucune conversion de base fiscale n'est implicite.
- **TVA d'achat pour l'affichage TTC** : résoudre exclusivement le `taxCode` actif du produit dans la source fiscale faisant autorité, avec un scope `PURCHASE` ou `BOTH`. Le modèle pricing doit recevoir le code, le taux effectivement appliqué et les métadonnées de provenance nécessaires (profil et période d'applicabilité). Un code absent, inactif ou de scope incompatible rend le calcul TTC invalide; aucun taux par défaut ni premier taux actif ne peut être substitué.
- **Arrondi** : tout arrondi de présentation TTC est une opération métier nommée, explicite et testée, à la frontière monétaire définie pour la devise. Le codec de persistance demeure exact et sans arrondi.
- **Historique** : toute base fiscale historique non fiable reste `LEGACY_UNKNOWN`. Elle n'est ni reconstruite ni réécrite comme Money v2 sans qualification explicite. Une mutation indépendante ne doit pas forcer sa conversion.

La décision précédente D2, approuvée le 2026-10-02, indiquait que `prixAchat` et `prixVente` étaient tous deux TTC. Elle est **remplacée** par le présent amendement : achat HT de référence et vente TTC de référence. La décision précédente est conservée ici pour traçabilité et ne décrit plus le contrat cible.

Les champs historiques ambigus (`prixAchatHt`, `prixVenteTaxe`, `tvaInclusePrixAchat`) restent présents jusqu'à une évolution additive du DTO et migration des consommateurs. Ils ne doivent pas être renommés ou réinterprétés silencieusement pendant une coexistence d'anciennes et nouvelles versions.

### D3 — Taxe — APPROUVÉE

Le taux appliqué à une ligne provient du `taxCode` et du profil fiscal actif, avec la taxe par défaut du profil si le code produit est absent selon le comportement existant. `CompanySettings.vatRate` devient le **taux par défaut de configuration**, utile pour le choix initial des nouveaux produits seulement; il ne remplace ni le profil, ni le code fiscal d'un produit ou d'une facture existante.

Dans le nouveau contrat, la valeur par défaut de configuration utilise une unité explicite `defaultVatRateFraction` (ratio décimal, par exemple `0.19`). `CompanySettings.vatRate` ne fournit pas le taux d'une ligne une fois le `taxCode` résolu. Les taux v1 déjà stockés ne sont pas normalisés par magnitude. `Product.tauxTva` et `tvaApplicable` sont maintenus pendant la transition; aucun retrait n'est autorisé dans cet ADR.

### D4 — Absence et zéro — APPROUVÉE

La cible conserve :

```text
NULL = tarif absent/non configuré
0    = tarif explicitement configuré à zéro
> 0  = tarif configuré positif
```

La création produit ne doit pas matérialiser un achat absent en zéro. Une édition ne change pas un tarif lorsque la requête omet/ne fournit pas de valeur non nulle; la capacité d'effacement explicite nécessite un contrat distinct (par exemple une commande PATCH explicite) et n'est pas introduite ici. Les tests existants de `prixVente` absent/zéro sont une base de compatibilité, mais le cas `prixAchat` reste à aligner.

### D5 — Précision et arrondi — PRINCIPE APPROUVÉ

Pour TN/TND, le contrat est une échelle de 3 décimales et `HALF_UP`. La devise fournit l'échelle de l'unité monétaire; la juridiction définit les règles fiscales/comptables; l'encaissement peut utiliser un incrément propre au moyen de paiement. L'arrondi s'applique aux frontières monétaires définies par le contrat, pas à chaque calcul intermédiaire. La précision de travail, l'échelle de stockage/affichage, l'arrondi de ligne/document et l'arrondi cash restent distincts. Les nouvelles opérations ne doivent pas choisir implicitement `TND`, 3 décimales ou `DEFAULT_TN` hors résolution explicite.

La règle exacte du point d'arrondi pour chaque opération doit respecter les frontières monétaires définies par son contrat; aucun arrondi prématuré intermédiaire. L'incrément cash est séparé et dépend du moyen de paiement. La preuve round-trip de précision reste le gate technique avant tout choix DDL. Les documents historiques ne sont pas recalculés.

### D6 — Vente sous coût — ARBITRÉE

Il n'existe pas de règle bloquante globale `prixVenteTTC > prixAchatTTC`. Une marge négative est permise et peut déclencher un avertissement non bloquant. La mesure est celle de S20 : `Net HT - Coût HT`, avec la `COST_POLICY` explicitement définie et le coût figé conformément au snapshot. Si un coût fiable n'est pas disponible, le système ne fabrique pas une marge et ne bloque pas la vente sur cette base. Cet arbitrage n'autorise pas une comparaison TTC simpliste ni une validation frontend faisant foi.

## Contrat API de transition proposé

Pas de breaking change dans cette phase. Pour une future livraison, appliquer une migration additive :

1. Publier les métadonnées opérationnelles de la société (devise ISO, décimales, politique d'arrondi) et les juridictions/profils réellement activés à partir des registres backend. Le frontend ne doit plus proposer une juridiction `PLANNED` comme choix actif.
2. Publier les nouvelles sémantiques sur des routes `/api/v2/...` dédiées. V1 conserve exactement son interprétation et ses routes. V2 expose `Money` avec `amount` décimal exact, `currencyCode` et `priceBasis` (`HT`/`TTC`) explicites; `LEGACY_UNKNOWN`/`UNKNOWN` ne sont que des états de lecture.
3. Pendant la coexistence, accepter les anciens DTO v1 sans modifier silencieusement leur interprétation. Les nouvelles écritures v2 doivent respecter la devise opérationnelle et la matrice active; toute valeur contradictoire est rejetée, jamais convertie ou relabellisée.
4. Garder les `currencyCode`, montants, taux et totaux des factures, paiements et retours comme snapshots immuables. Les nouvelles factures prennent la devise opérationnelle de la société; aucun historique n'est converti rétroactivement.
5. Déprécier `Product.devise` seulement après inventaire des lignes où elle diffère de la devise société et après compatibilité de tous les clients. Tant que le champ existe, les réponses legacy continuent de le renseigner.

Les requêtes Setup `currency`/`vatRate` ne doivent plus être ignorées sans indication : une prochaine évolution devra soit les valider et les appliquer selon un contrat explicite, soit retirer/documenter ces champs dans une version compatible. Le choix entre devise dérivée du pays et devise société indépendante est tranché ici en faveur de la devise société, sans confondre pays physique et juridiction fiscale.

## Migration des données — garde-fous

Avant toute migration, établir un rapport read-only par base cible comprenant :

- valeurs et nullabilité réelle de `prixAchat`, `prixVente`, `devise`, `tauxTva`, `taxCode` et unité de base par produit;
- répartition des devises produit/société/facture et lignes incohérentes;
- distribution de `vatRate` stocké entre fractions (`0.19`) et pourcentages (`19`), sans normalisation automatique;
- provenance des devises de bons de commande préremplies historiquement par V9 et prix éventuellement transformés par V3;
- présence de tarifs non-base explicites et cohérence des tarifs hiérarchiques;
- couverture des snapshots de taxe/devise sur factures historiques et autres documents commerciaux.

Règles de migration :

- ne jamais convertir les montants d'après le seul champ devise;
- ne jamais convertir `NULL` en zéro, ni zéro en `NULL`;
- ne pas inférer si un ancien prix est HT ou TTC à partir de son seul montant;
- ne pas écraser les snapshots fiscaux/documentaires historiques;
- les enregistrements ambigus sont signalés et rapprochés explicitement, pas réparés heuristiquement;
- vérifier le schéma physique et les migrations avant de compter sur la nullabilité observée dans JPA.

## Impacts attendus

- Les écrans de création/édition affichent explicitement l'achat HT comme référence administrateur, le TTC d'achat calculé à l'agent, la vente TTC et la devise société; les prix indicatifs restent visuellement distincts des tarifs persistés.
- Le POS continue d'utiliser `prixVente` pour l'unité de base et un tarif exact pour les autres unités; `PricingResolver`, `StockUnitConverter`, `StockIdentity` et les règles S17 ne sont pas modifiés par ce contrat.
- Les produits exonérés ou à taux réduit gardent leur `taxCode`; le taux global société ne peut pas écraser leur fiscalité.
- Toute future conversion de devise ou migration de prix devient une action explicite, auditable et testée.

## Critères d'acceptation avant implémentation

- D1–D6 et les six arbitrages S19.3 sont décidés. La preuve technique de précision reste le gate séparé avant DDL/implémentation.
- Contrat ancien/nouveau des endpoints Setup, Admin société, Produit pricing et création de facture versionné/documenté.
- Inventaire du schéma réel et des données de production/copie contrôlée terminé.
- Tests d'intégration couvrant devises société, taux configurés vs taxCode, TTC/HT, `NULL/0/positif`, anciens DTO et snapshots historiques.
- Aucun changement à S16/S17, aucune conversion automatique, aucun runtime déclaré sur la seule base d'une compilation.

## Vérification de cette phase

```text
Audit DTO/API : effectué statiquement
Audit schéma SQLite local : effectué en lecture seule (version 22)
Audit données métier locales : agrégats seulement, lecture seule
Amendement D2 : ratifié le 2026-10-09; décision antérieure conservée ci-dessus
Code applicatif et données : inchangés par cet amendement
Tests / build : non exécutés pour l'amendement documentaire
Runtime : non vérifié; le fichier lu n'est pas relié à un processus serveur vérifié
Statut ADR : contrat métier amendé; preuve technique de précision en attente; intégration opérationnelle non autorisée
```
