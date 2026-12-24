# S20 — GLOBAL FINANCIAL / FISCAL FOUNDATION
## Architecture & Design Lock (S20.0)

**Sprint :** S20.0  
**Date :** 2026-09-07  
**Statut :** DESIGN LOCK — READ-ONLY AUDIT & ARCHITECTURAL FOUNDATION (FINALISÉ)  
**Objectif :** Unifier le socle fiscal, monétaire et de marge sous une autorité backend unique (norme ERP type Odoo), sans modifier prématurément le code métier de TVA, Devise ou Marge.

---

## 1. Invariants Fiscaux et Métier Verrouillés 🔒

| Invariant | Formulation Canonique | Statut |
|---|---|---|
| **INV-FISCAL-01** | La nationalité de l'utilisateur n'a **JAMAIS** d'autorité fiscale. | 🟢 LOCKED |
| **INV-FISCAL-02** | La langue de l'utilisateur (`preferredLanguage`) n'a **JAMAIS** d'autorité fiscale ni monétaire. | 🟢 LOCKED |
| **INV-FISCAL-03** | Le lieu de connexion / géolocalisation IP n'a **JAMAIS** d'autorité fiscale légale. | 🟢 LOCKED |
| **INV-FISCAL-04** | Le **pays fiscal de l'entreprise** (`fiscalCountryCode`) est l'unique racine de résolution de la localisation fiscale. | 🟢 LOCKED |
| **INV-FISCAL-05** | La localisation fiscale détermine la devise légale, le profil de taxes et les règles d'arrondi. | 🟢 LOCKED |
| **INV-FISCAL-06** | Le **Backend est l'unique autorité fiscale**. Tout calcul ou déduction côté client est purement indicatif. | 🟢 LOCKED |
| **INV-FISCAL-07** | Le registre frontend (`geo-currency.registry.ts`) est descriptif (aide à la saisie), jamais autoritatif. | 🟢 LOCKED |
| **INV-FISCAL-08** | La TVA est basée sur la ligne et la position fiscale de la transaction. | 🟢 LOCKED |
| **INV-FISCAL-09** | Une facture commerciale peut légalement comporter **plusieurs taux de TVA distincts** (multi-taxe). | 🟢 LOCKED |
| **INV-FISCAL-10** | Tout paramètre fiscal historique (taux appliqué, devise, montants) est **immédiatement figé (snapshot)** à la validation. | 🟢 LOCKED |
| **INV-FISCAL-11** | La marge bénéficiaire est **strictement calculée sur le montant Net HT** (`marge = Net HT - Coût HT`). | 🟢 LOCKED |
| **INV-FISCAL-12** | La TVA n'est **JAMAIS** une composante de la marge ni un revenu de l'entreprise. | 🟢 LOCKED |
| **INV-FISCAL-13** | La politique de valorisation des coûts (`COST_POLICY`) doit être explicite (ex: PAMP, Dernier Achat, Standard). | 🟢 LOCKED |
| **INV-FISCAL-14** | Le coût des articles vendus est figé (snapshot) lors de la validation commerciale ; il ne varie plus avec les achats futurs. | 🟢 LOCKED |
| **INV-FISCAL-15** | Le bootstrap financier est **strictement idempotent** (`same fiscalCountry + same state → same configuration`). | 🟢 LOCKED |

### Clarification de compatibilité S19.3 (2026-10-02)

`CompanySettings.currency` porte la devise opérationnelle des nouveaux montants. `fiscalCountryCode` reste l'autorité des profils et règles fiscales. Une combinaison devise/juridiction n'est permise que si le backend la déclare explicitement supportée. Matrice initiale : TN/TND active; TN/EUR, TN/USD et toutes les autres paires inactives par défaut. INV-FISCAL-05 ne permet ni au bootstrap d'écraser silencieusement la devise opérationnelle, ni de convertir ou relabelliser des montants; la compatibilité de devise légale est une contrainte de la matrice des paires. Le test EUR/TN ne rend pas cette paire active.

L'échelle de devise demeure une métadonnée monétaire; les règles fiscales/comptables relèvent de la juridiction et un incrément d'encaissement peut dépendre du moyen de paiement. Les valeurs exactes et le round-trip de précision restent soumis au gate S19.3. Cet addendum clarifie le contrat documentaire sans modifier le code ou les données.

---

## 2. Audit Réel du Code & Cartographie des Dettes

### 2.1 Audit des Consommateurs de `system_config` (Résultat d'Inspection)
L'audit exhaustif des appels dans `MyStocky_backend` démontre que :
- `SystemConfigKey.CURRENCY` et `SystemConfigKey.DEFAULT_TAX_RATE` sont **exclusivement des écritures parasites** dans `SetupBootstrapService` et `CompanyService`.
- **Aucune classe** dans tout le backend n'exécute de `get` ou de lecture sur ces clés.
- Toutes les lectures financières réelles passent par `CompanyConfigService` qui interroge `CompanySettingsJpa`.
- **Décision S20.0 :** `quickFinalize()` et `SetupBootstrapService` cesseront d'écrire ces valeurs fantômes. Les clés sont classées `LEGACY_UNUSED_FINANCIAL` et ne seront retirées qu'après bascule complète de S20.0.

### 2.2 Requalification de la Persistance : Configuration Active vs Snapshot
- Les champs dans `CompanySettingsJpa` (`currency`, `currencyDecimals`, `vatRate`) constituent la **Configuration Financière Active Dénormalisée** (*Current Active Financial Configuration*), et **NON un snapshot**.
- Le terme **Snapshot** est strictement réservé aux pièces comptables historiques immuables (`InvoiceLineSnapshot`, S20.4).

### 2.3 Dette de TVA Mono-Taux
- [`FactureTaxService.java:102-104`](file:///d:/DigilutionProjects/SMP Lite/MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/facture/FactureTaxService.java#L102-L104) interdit les lignes à taux différents.
- **Réalité fiscale tunisienne (TN) :** Ministère des Finances documente un taux général de **19%**, et des taux réduits de **13%** et **7%** (plus exonéré **0%**). Cette restriction sera levée en S20.2.

---

## 3. Architecture du Noyau S20.0 (Configuration Kernel)

### 3.1 Découplage Conceptuel Strict
```text
Entreprise (Company)
├── countryCode           → Pays physique / administratif (ex: adresse du magasin)
├── fiscalCountryCode     → Autorité fiscale applicable (ex: "TN")
└── financialConfiguration (Active)
       │
       └── FiscalLocalization ("TN")
              ├── currencyCode: "TND" (decimals=3, symbol="DT")
              ├── taxProfile (TVA 19%, 13%, 7%, 0%)
              ├── roundingPolicy (scale=3, HALF_UP)
              └── fiscalRules

Utilisateur (User)
├── nationality           ❌ Zéro autorité fiscale
├── preferredLanguage     ❌ Zéro autorité fiscale (préférence UI)
└── timezone              ❌ Zéro autorité fiscale
```

### 3.2 Modèle de Données `TaxDefinition` & `TaxProfile`

Chaque taxe est historiquement traçable avec `BigDecimal` strict (aucun flottant) :

```java
public record TaxDefinition(
    String code,                  // "TVA_19", "TVA_13", "TVA_7", "EXO_0"
    String name,                  // "TVA Normale 19%", etc.
    BigDecimal rate,              // new BigDecimal("0.190")
    TaxScope scope,               // SALES, PURCHASE, BOTH
    boolean includedInPrice,      // false (HT) ou true (TTC)
    boolean active,
    LocalDate effectiveFrom,      // Date début d'effet
    LocalDate effectiveTo         // Date fin d'effet (nullable si active)
) {}

public record TaxProfile(
    String id,                    // "TN_STANDARD_2026"
    String countryCode,           // "TN"
    LocalDate effectiveFrom,      // 2026-01-01
    LocalDate effectiveTo,        // null (actuel)
    String defaultSalesTaxCode,   // "TVA_19"
    String defaultPurchaseTaxCode,// "TVA_19"
    List<TaxDefinition> taxes     // [TVA_19, TVA_13, TVA_7, EXO_0]
) {}
```

### 3.3 Périmètre des Pays dans le Registre (`FiscalLocalizationRegistry`)

Pour éviter de prétendre supporter des juridictions non auditées, les pays ont un statut explicite :

```java
public enum LocalizationStatus {
    ENABLED,      // Validé juridiquement et actif en production
    PLANNED       // Conception connue, non activé en production
}
```

- **`TN` (Tunisie) :** `ENABLED` 🟢
  - Devise : `TND`, 3 décimales, symbole `DT` / `د.ت`.
  - Taxes : `TVA_19` (0.190, défaut), `TVA_13` (0.130), `TVA_7` (0.070), `EXO_0` (0.000).
  - Arrondi : `HALF_UP`, échelle 3.
- **`FR` (France) :** `PLANNED` 🟡 (EUR, 2 décimales, 20%, 10%, 5.5%, 2.1%)
- **`DZ` (Algérie) :** `PLANNED` 🟡 (DZD, 2 décimales, 19%, 9%)
- **`MA` (Maroc) :** `PLANNED` 🟡 (MAD, 2 décimales, 20%, 14%, 10%, 7%)

Tout pays autre que `TN` demandé en production recevra un refus explicite ou une redirection contrôlée, garantissant l'intégrité légale.

### 3.4 Idempotence du Bootstrap Backend

```text
SetupBootstrapService.executeCompanyStep(request)
        │
        ├── Entrée : fiscalCountry = "TN", language = "fr" (aucun taux ni devise imposés)
        │
        ├── 1. resolveFiscalLocalization("TN")
        │      Vérifie status == ENABLED
        │
        ├── 2. Applique de façon idempotente dans CompanySettingsJpa :
        │      setCountry("TN")
        │      setFiscalCountry("TN")
        │      setCurrency("TND")
        │      setCurrencyDecimals(3)
        │      setVatRate(0.19)
        │      setUpdatedAt(now)
        │
        └── 3. Même entrée répétée N fois → État résultant identique garanti
```

### 3.5 Traçabilité `/api/setup/status`

L'endpoint de statut reflète la source autoritaire de configuration :

```json
{
  "country": "TN",
  "fiscalCountry": "TN",
  "currency": "TND",
  "currencyDecimals": 3,
  "defaultTaxRate": 0.190,
  "fiscalLocalization": "TN",
  "configurationSource": "FISCAL_LOCALIZATION"
}
```

---

## 4. Frontière Stricte de S20.0

> [!IMPORTANT]
> **S20.0 ne modifie AUCUN calcul commercial ou de stock :**
> - ❌ Aucun calcul de TVA de facture n'est altéré en S20.0.
> - ❌ Aucun calcul de marge n'est altéré en S20.0.
> - ❌ Aucun endpoint de remise globale n'est créé en S20.0.
> 
> **S20.0 réalise exclusivement :**
> 1. Résolution de la localisation fiscale par pays.
> 2. Stockage autoritaire de la configuration active dans `CompanySettingsJpa`.
> 3. Exposition de la configuration financière résolue via l'API.
> 4. Validation et verrouillage de l'idempotence au bootstrap.

---

## 5. Feuille de Route et Enchaînement des Dépendances

```text
S20.0 Fiscal Localization & Kernel (TN Enabled)
      │
      ├──→ S20.1 Currency Architecture (Devises actives, ISO 4217)
      │
      └──→ S20.2 Tax / TVA Engine (Multi-taux, positions fiscales)
                │
                └──→ S20.4 Financial Snapshots (Immuabilité des factures)
                           │
                           └──→ S20.3 Cost & Margin Engine (Net HT, COST_POLICY)
                                      │
                                      └──→ S19.1-E Global Discount
```

> **Règle d'ordonnancement :** `S20.4 Financial Snapshots` est positionné **AVANT** la finalisation de `S20.3 Margin Engine`, de sorte que le moteur de marge s'appuie nativement sur des valeurs de coût historiques immuables et non sur des prix dynamiques réinscriptibles.
