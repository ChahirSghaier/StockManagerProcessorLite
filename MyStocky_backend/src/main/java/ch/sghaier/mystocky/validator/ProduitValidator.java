package ch.sghaier.mystocky.validator;

import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.exception.MyStockyException;
import java.math.BigDecimal;

public class ProduitValidator {
    /**
     * Valider CreateProduitRequest
     */
    public static void validateCreateRequest(CreateProduitRequest request) {
        if (request.getSku() == null || request.getSku().trim().isEmpty()) {
            throw new MyStockyException("SKU est obligatoire", "INVALID_SKU", 400);
        }
        if (request.getNom() == null || request.getNom().trim().isEmpty()) {
            throw new MyStockyException("Nom est obligatoire", "INVALID_NOM", 400);
        }
        if (request.getCategorieId() == null || request.getCategorieId().trim().isEmpty()) {
            throw new MyStockyException("Catégorie est obligatoire", "INVALID_CATEGORIE", 400);
        }
    }


}

