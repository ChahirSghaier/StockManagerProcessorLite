package ch.sghaier.mystocky.dto.produit;

import lombok.Builder;
import lombok.Data;

/**
 * Réponse de la règle métier SKU explicite.
 * {@code available} = le SKU est libre (aucun produit actif ni archivé ne l'utilise).
 * {@code archived}  = le SKU est déjà utilisé par un produit désactivé (historique).
 */
@Data
@Builder
public class SkuCheckResponse {
    private String sku;
    private boolean available;
    private boolean archived;
}
