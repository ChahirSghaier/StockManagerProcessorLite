# S19.x - ADR de persistence Money

| Champ | Valeur |
|---|---|
| Statut | RATIFIED |
| Perimetre | Representation canonique des nouvelles valeurs Money v2 dans SQLite/JPA |
| Systeme | Monolithe Spring Boot / SQLite |
| Code / schema / donnees operationnels | Inchangés; seuls les artefacts isoles P2.2 sont ajoutes |
| Gate precision | FAIL / BLOCKING jusqu'a preuve SQLite/JPA complete |

Cet ADR ratifie la representation persistante Money v2. Il autorise la policy versionnee, la canonicalisation explicite et le codec pur comme fondation testee. L'addendum P2.2 ci-dessous autorise en plus une preuve Hibernate/JPA strictement isolee avec un schema SQLite temporaire. Il n'autorise aucun branchement aux workflows operationnels, aux colonnes existantes ou aux donnees historiques. Les champs legacy restent des decisions separees.

## 1. Contexte et preuves

Les caracterisations S19.3 et S19.x ont teste les deux chemins produit :

```text
POST /api/produits
  -> chemin historique

PATCH /api/produits/{id}/pricing
  -> UpdateProductUseCase
  -> ProductPricingPort
  -> JpaProductAdapter
```

Dans les deux cas, la valeur est exacte avant persistence. La colonne `products.prix_achat/prix_vente` declaree `NUMERIC(38,2)` est stockee par SQLite comme `REAL` pour plusieurs decimaux. La lecture peut exposer ou masquer cette perte. Le chemin v2 montre aussi la coercition de `10.000` vers `INTEGER 10` avec perte d'echelle, et de `999999999999999999.999` vers `INTEGER 1000000000000000000` sans refus.

Le meme schema contient d'autres representations financieres : colonnes `FLOAT` dans `product_pricing`, `invoices` et `invoice_lines`, colonnes `DECIMAL/NUMERIC` dans `payment_ledger`, `purchase_order_lines` et des tables POS. Cet ADR ne declare donc pas ces chemins deja convertis ni ne ferme le gate global.

## 2. Decision ratifiee

Retenir **INTEGER signe en unites mineures pour les nouvelles valeurs Money v2**, avec echelle explicite par devise et borne de representation verifiee avant l'ecriture.

Le domaine continue de manipuler :

```text
Money(amount: BigDecimal, currency: Currency, priceBasis: PriceBasis)
```

Le domaine ne connait ni `amount_minor`, ni le type SQLite, ni les limites du codec. L'adapter de persistence encode et decode la valeur.

La frontiere API/use case produit d'abord un `Money` canonique selon la policy de devise. Le codec cible suit ensuite ce contrat :

```text
encode: canonicalAmount.movePointRight(currencyScale).longValueExact()
decode: BigDecimal.valueOf(amountMinor, persistedCurrencyScale)
```

Le chemin normatif est :

```text
API input
  -> validation de l'echelle par currency policy
  -> arrondi HALF_UP explicite si le use case l'autorise, sinon refus
  -> Money canonique a l'echelle de la devise
  -> codec: movePointRight(currencyScale)
  -> longValueExact()
  -> SQLite INTEGER
```

Un montant d'echelle inferieure peut etre complete par des zeros sans perte. Un montant d'echelle superieure est refuse par defaut; seul un use case autorisant explicitement l'arrondi peut demander `HALF_UP` avant la construction du `Money` canonique. Le codec JPA ne valide pas une regle metier et n'arrondit jamais. L'ecriture verifie la borne avant le bind SQLite; aucune conversion flottante, troncature ou coercition SQLite n'est admise.

### Echelle et arrondi

- Une policy centrale associe une echelle contractuelle a chaque devise prise en charge; elle ne reutilise pas `CompanySettings.currencyDecimals`, qui releve de l'affichage.
- L'echelle utilisee est persistee avec le montant afin qu'une evolution future des metadonnees de devise ne reinterprete pas silencieusement les historiques.
- Pour TND, l'echelle canonique est 3. `10.000` est donc represente avec l'echelle 3. `HALF_UP` s'applique uniquement a la frontiere explicite autorisee, jamais dans le codec JPA.
- Une devise sans echelle reconnue ou prise en charge est refusee pour une nouvelle ecriture. Une valeur legacy dont la devise ou la provenance est incertaine reste `LEGACY_UNKNOWN` et n'est pas convertie par inference.

### Absence, zero et metadonnees

- `NULL` persiste comme absence (`amount_minor IS NULL`); zero persiste comme entier `0`.
- Le code ISO de devise est explicite. `priceBasis` est explicite pour toute nouvelle valeur de prix (`HT` ou `TTC`); `LEGACY_UNKNOWN` est reserve a la lecture historique.
- L'echelle snapshottee, la devise et la base fiscale sont des details de persistence associes a chaque Money ou a son enregistrement proprietaire. Leur disposition physique exacte (colonnes ou ligne enfant) est a definir par agregat, sans changer le contrat du Value Object.

### Bornes

SQLite INTEGER est un entier signe 64 bits. Pour TND a trois decimales, l'intervalle representable est :

```text
-9,223,372,036,854,775.808 a +9,223,372,036,854,775.807 TND
```

La borne superieure est `9,223,372,036,854,775.807 TND`; `9,223,372,036,854,775.808 TND` depasse `Long.MAX_VALUE` d'une unite mineure et doit etre refuse. De meme :

```text
999999999999999999.999 TND * 1000
= 999999999999999999999 minor units
> 9223372036854775807 (Long.MAX_VALUE)
```

Ce montant doit donc etre refuse explicitement avec une erreur de domaine/API deterministe; il ne peut pas etre accepte par le codec INTEGER/int64, et ne doit jamais etre arrondi, sature ou converti silencieusement. Si l'exigence est de l'accepter exactement, il faut abandonner INTEGER/int64 comme format physique pour une representation a precision/plage superieure. Les sommes et calculs cumules doivent conserver une representation BigDecimal/BigInteger cote application ou verifier leur propre borne; un `SUM(INTEGER)` SQLite n'est pas une garantie sans overflow.

## 3. Comparaison des options

| Option | Exactitude / echelle | SQL | Bornes / devises | Verdict |
|---|---|---|---|---|
| INTEGER en unites mineures | Exacte dans la borne; echelle reconstruite depuis la metadata snapshottee | Comparaisons/index numeriques naturels; sommes bornees | Borne int64 explicite; policy d'echelle par devise requise | **RATIFIEE** pour Money v2; overflow refuse |
| TEXT decimal canonique | Exacte et plage tres large; echelle stockable telle quelle | Tri lexicographique incorrect pour les montants; arithmetique et agregats doivent passer par BigDecimal ou une extension verifiee | Peu de limite de precision, mais exige validation et parsing partout | Alternative si une exigence metier impose une plage superieure a int64 |
| NUMERIC/DECIMAL + mapping JPA adapte | Ne garantit pas l'exactitude avec l'affinite SQLite observee | Aspect SQL familier mais classe de stockage non garantie | Reproduit le risque REAL; un converter ne change pas l'affinite de la colonne | **Rejetee** comme garantie autonome |

Un converter qui encode le decimal sous forme texte releve de l'option TEXT; un converter qui encode des unites mineures releve de l'option INTEGER. Le mapping JPA, a lui seul, n'est pas une quatrieme representation exacte.

## 4. Portee et coexistence legacy

La decision porte sur le format canonique des nouvelles valeurs Money v2, pas sur un backfill global.

- Les colonnes `products.prix_*` existantes, `product_pricing` et les autres colonnes financieres ne sont pas modifiees par cet ADR.
- Les valeurs historiques stockees en `REAL/FLOAT` ne permettent pas toujours de retrouver le decimal voulu a l'origine. Aucune migration automatique ne doit inventer cette intention, l'echelle, la devise ou `priceBasis`.
- Un cutover d'agregat devra inventorier et basculer ses lecteurs vers une source canonique unique. Pas de dual-write. Le format legacy peut rester en lecture de compatibilite pendant une migration explicite, mais ne doit pas demeurer une seconde source d'ecriture.
- La table `product_pricing` de type FLOAT n'est pas promue par cet ADR en source de verite operationnelle.
- Les snapshots historiques facture, paiement et retour restent immuables; leur qualification ne doit pas recalculer les montants depuis les parametres fiscaux courants.

## 5. Portee d'implementation autorisee

La decision de capacite est ratifiee : les montants hors borne sont refuses, dont `999999999999999999.999 TND`. L'implementation immediate peut ajouter et tester :

1. une policy versionnee `Currency -> scale`, sans dependance aux decimales d'affichage de `CompanySettings`;
2. une canonicalisation au niveau applicatif, exacte par defaut et avec `HALF_UP` uniquement sur demande explicite;
3. un codec pur `Money <-> INTEGER signed 64-bit minor units`, sans arrondi ni conversion flottante.

Cette autorisation ne couvre pas les entites JPA, les adapters operationnels, le schema, les colonnes financieres existantes, les API, les migrations ou les donnees. Avant tout cutover, il faudra inventorier par agregat les colonnes monetaires, lecteurs directs et calculs SQL, puis definir un plan de source de verite unique sans dual-write et qualifier les lignes historiques `LEGACY_UNKNOWN`.

### Addendum P2.2 - preuve Hibernate/JPA et SQLite isolee

Cet addendum est ratifie et autorise uniquement la preuve d'infrastructure suivante :

- un modele de persistence Money v2 isole, son mapping Hibernate/JPA et un adapter dedie reutilisant `MoneyPersistenceCodec`;
- un schema de test cree/detruit par Hibernate dans une base SQLite temporaire;
- des tests JPA reels de round-trip, metadonnees, bornes, stockage SQLite et absence de mutation en cas d'overflow.

L'entite isolee ne doit pas etre ajoutee au scan JPA de production ni l'adapter enregistre comme bean operationnel. Cette preuve n'autorise ni route HTTP, ni writer existant, ni use case operationnel a utiliser cet adapter. Elle n'autorise aucune modification des colonnes `products.prix_achat`, `products.prix_vente`, des prix JSON par unite ou de `product_pricing`; aucun dual-write, backfill, migration historique ou changement de donnees metier n'est permis. S16/S17 restent hors perimetre.

Le mapping persiste `amount_minor` comme SQLite `INTEGER` nullable, ainsi que le code devise, l'echelle snapshottee, la version de policy et `PriceBasis`. L'absence est representee par des metadonnees toutes nulles; zero reste un montant present. Le codec existant est reutilise et ne fait aucun arrondi ni conversion flottante. La valeur doit etre encodee et validee avant toute mutation de l'entite; un overflow ne doit persister aucun changement, y compris aux autres champs de la meme commande de test.

Pour `Long.MIN_VALUE`, le contrat technique est explicite : le codec doit pouvoir l'encoder/decoder exactement pour une devise et des metadonnees valides (TND, scale 3 : `-9223372036854775.808`). Un rejet ulterieur comme prix releve d'une regle domaine/cas d'usage distincte; il ne doit pas etre presente comme une limite du codec ou de SQLite.

Le test de `Long.MIN_VALUE` porte sur la representation technique du codec et le round-trip JPA. Il ne ratifie pas l'acceptation des montants negatifs comme prix dans les workflows metier.

La preuve P2.2 couvre `0`, `0.001`, `1.001`, `10.001`, `10.000`, `NULL`, `Long.MAX_VALUE`, `Long.MIN_VALUE` et le rejet de `999999999999999999.999 TND`. Elle verifie l'echelle canonique, toutes les metadonnees, `typeof(amount_minor) = 'integer'` pour les valeurs presentes, l'absence de stockage flottant, et l'absence de mutation persistante apres overflow. Elle utilise le mapping Hibernate/JPA reel sur une SQLite temporaire, pas seulement JDBC.

Cette preuve valide uniquement le mapping/adaptateur isole. Elle ne clot pas le gate Money precision, ne prouve pas le cutover Product/Pricing, le runtime authentifie ou la migration legacy.

## 6. Gate de preuve end-to-end

Le gate ne pourra passer que si des tests SQLite/JPA reels prouvent :

- TND scale 3, `HALF_UP` uniquement aux operations explicitement autorisees;
- `0.001`, `1.001`, `10.001` exacts apres write/read;
- `10.000` relu a l'echelle canonique 3;
- `NULL` absent et `0` configure, distincts au niveau SQL et domaine;
- devise/echelle/base fiscales preservees sans relabellisation;
- montant au maximum int64 exact et montant hors borne refuse sans mutation;
- aucun REAL/FLOAT sur le chemin Money v2;
- API, DTO, domaine, adapter, SQLite, repository et reponse coherents;
- migrations temporaires et lecteurs historiques preserves sans conversion heuristique;
- aucune modification des invariants S16/S17.

Les tests P2.2 ne prouvent que le sous-gate de persistence isole. Les exigences end-to-end de ce gate restent ouvertes apres leur succes.

## 7. Etat

```text
Money v2 persistence representation   INTEGER minor units - RATIFIED
TND scale / signed int64 bounds       RATIFIED
Policy / canonicalizer / pure codec  AUTHORIZED
Isolated JPA adapter + test schema   AUTHORIZED / P2.2 ONLY
Production JPA scan / bean wiring    NOT AUTHORIZED
Operational adapter / schema / API   NOT AUTHORIZED
Legacy columns / data                 UNCHANGED
Legacy conversion                     NOT DECIDED / NO HEURISTIC
CurrencyScalePolicy v1                 IMPLEMENTED / UNIT TESTED
Money canonicalizer                   IMPLEMENTED / UNIT TESTED
Pure int64 codec                      IMPLEMENTED / UNIT TESTED
SQLite INTEGER JDBC proof              PASS / NOT JPA
Isolated Hibernate/JPA + SQLite proof  PASS / P2.2
Operational JPA/schema cutover         NOT AUTHORIZED
Money precision gate                  FAIL / BLOCKING
S19.4                                 OPEN
S19.x                                 NOT LOCKED
```

## References

- `docs/architecture/S19.4-MODULAR-MONOLITH-BOUNDARIES-ADR.md` - Money domain invariants and prior INTEGER-minor target.
- `src/test/java/ch/sghaier/mystocky/services/produit/S19_3PrecisionRoundTripIntegrationTest.java` - historical product path characterization.
- `src/test/java/ch/sghaier/mystocky/services/produit/UpdateProductMoneySQLiteCharacterizationTest.java` - migrated Product/Pricing path characterization.
- `src/test/java/ch/sghaier/mystocky/pricing/internal/persistence/MoneyPersistenceSQLiteCodecIntegrationTest.java` - isolated SQLite INTEGER proof for the pure codec; not a JPA or product-column cutover proof.
- `src/main/resources/schema.sql` - current financial column declarations.
