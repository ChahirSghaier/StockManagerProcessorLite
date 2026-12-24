# GLOBAL_DISCOUNT_SPEC — Spécification du Contrat de Remise Globale

**Sprint :** S19.1-E  
**Statut :** PROPOSÉ POUR DÉCISION MÉTIER (BLOCKED tant que non validé)  
**Date :** 2026-09-07  
**Périmètre :** Factures de vente (SMP Lite)

---

## 1. Contexte & Invariants

1. **S19.1-A (Verrouillé) :** L'absence de remise sur les lignes de facture (`LigneFacture`) est un invariant absolu. Aucune colonne de remise ne sera ajoutée à `LigneFacture`.
2. **S19.1-B (Verrouillé) :** La validation métier (`validerFactureEnAttente`) déclenche la vérification du stock et le mouvement `EXIT`. Le paiement (`payerFacture`) est un acte purement financier qui exige le statut `VALIDEE` ou `PARTIELLEMENT_PAYEE`.
3. **Sécurité financière :** Le calcul de la remise globale est **exclusivement serveur**. Le client ne peut envoyer que la consigne (type + valeur) ; tous les totaux, arrondis et contraintes sont calculés et validés par le backend.

---

## 2. Modèle Mathématique & Base de Calcul

### 2.1 Types de Remise (`DiscountType`)

```java
public enum DiscountType {
    FIXED,       // Montant fixe en devise (TND)
    PERCENTAGE   // Pourcentage (ex: 5.000 pour 5%)
}
```

### 2.2 Base de Calcul (Option HT vs Option TTC)

Deux approches comptables sont possibles. La décision métier doit trancher :

#### Option 1 : Remise commerciale avant TVA (sur base HT) — *Recommandée fiscalement*
Dans la comptabilité commerciale standard, la remise est appliquée sur le total HT, réduisant la base taxable :
- `montantHTBrut` = $\sum \text{sousTotal lignes}$
- `remiseHT` = 
  - si `FIXED` : $\min(\text{valeur}, \text{montantHTBrut})$
  - si `PERCENTAGE` : $\text{montantHTBrut} \times \frac{\text{valeur}}{100}$
- `montantHTNet` = $\text{montantHTBrut} - \text{remiseHT}$
- `tva` = $\text{montantHTNet} \times \text{tauxTVA}$
- `netAPayer` = $\text{montantHTNet} + \text{tva}$

#### Option 2 : Remise financière en pied de facture (sur base TTC)
La TVA reste calculée sur le HT brut, et la remise vient en déduction directe du net à payer :
- `montantHT` = $\sum \text{sousTotal lignes}$
- `tva` = $\text{montantHT} \times \text{tauxTVA}$
- `montantTTC` = $\text{montantHT} + \text{tva}$
- `remiseGlobale` = 
  - si `FIXED` : $\min(\text{valeur}, \text{montantTTC})$
  - si `PERCENTAGE` : $\text{montantTTC} \times \frac{\text{valeur}}{100}$
- `netAPayer` = $\text{montantTTC} - \text{remiseGlobale}$

> **Question de validation métier :** Confirmer le choix entre **Option 1 (HT - base taxable réduite)** et **Option 2 (TTC - déduction financière)**.

---

## 3. Règles d'Arrondi & Précision

Conformément à la politique monétaire SMP Lite :
- **Échelle :** `MONEY_SCALE = 3` (millimes tunisiens, TND).
- **Mode d'arrondi :** `RoundingMode.HALF_UP`.
- **Formule :** 
  ```java
  BigDecimal.setScale(3, RoundingMode.HALF_UP)
  ```
- Aucun montant intermédiaire ne doit conserver plus de 3 décimales après persistance.

---

## 4. Contraintes de Validation (Invariants Serveur)

Toute requête de modification de remise doit satisfaire les préconditions suivantes :

| Contrainte | Règle | Erreur HTTP |
|---|---|---|
| Non-négativité | `discountValue >= 0` | 400 BAD_REQUEST ("La remise ne peut pas être négative") |
| Pourcentage max | Si `PERCENTAGE`, `discountValue <= 100.0` | 400 BAD_REQUEST ("Le pourcentage ne peut excéder 100%") |
| Montant max | Si `FIXED`, `discountValue <= totalBase` | 400 BAD_REQUEST ("La remise ne peut excéder le total") |
| Solvabilité | `netAPayer >= 0` | 400 BAD_REQUEST |
| Reste à payer cohérent | `resteAPayer = max(0, netAPayer - montantPaye)` | Recalcul automatique |

---

## 5. Workflow & Statuts Autorisés

### Modèle Canonique Recommandé : Commercial pré-validation

```text
       [ EN_ATTENTE ]
             │
             ├── Modification commerciale (lignes, remise globale)
             │
             ▼
      validerFacture()
             │
             ├── 1. Validation métier (client, lignes, montants)
             ├── 2. Impact stock : EXIT sur STORAGE_AREA
             │
             ▼
        [ VALIDEE ] 🔒 (montants et lignes figés)
             │
             ▼
       payerFacture()
             │
             ├── Contrôle : montantPaye <= netAPayer
             │
             ▼
     [ PARTIELLEMENT_PAYEE / PAYEE ]
```

### Justification du Modèle Pré-Validation
1. **Verrouillage comptable :** Une facture validée a déjà produit ses effets sur le stock (`EXIT`). Modifier son montant après validation créerait un décalage entre la valorisation du mouvement de stock et la pièce commerciale.
2. **Intégrité du paiement :** Si la remise n'est modifiable qu'en `EN_ATTENTE`, le problème du traitement d'une remise postérieure à un paiement partiel (`remise > resteAPayer`) est mathématiquement éliminé.
3. **Traçabilité :** Une fois validée, la facture est une pièce fiscale définitive.

> **Règle :** L'application d'une remise globale est **strictement interdite** sur les statuts `VALIDEE`, `PARTIELLEMENT_PAYEE`, `PAYEE`, `ANNULEE`.

---

## 6. Structure des Données Proposée (pour implémentation future)

### 6.1 Champs dans `Facture` (entité)
```java
// Remise globale
private DiscountType remiseType;        // FIXED ou PERCENTAGE
private BigDecimal remiseValeur;        // Valeur saisie (ex: 10.000 ou 5.000)
private BigDecimal remiseMontant;       // Montant calculé en TND déduit
private BigDecimal netAPayer;           // montantTTC - remiseMontant (ou HT net + tva)
```

### 6.2 DTO Request
```java
public class ApplyGlobalDiscountRequest {
    @NotNull
    private DiscountType discountType;
    
    @NotNull
    @DecimalMin(value = "0.000")
    private BigDecimal discountValue;
}
```

### 6.3 Audit & Idempotence
- Toute modification de remise en `EN_ATTENTE` met à jour `dateModification` et consigne l'opérateur `userId`.
- Si un endpoint dédié `PUT /factures/{id}/remise` est créé, il recalcule les totaux de manière idempotente.
