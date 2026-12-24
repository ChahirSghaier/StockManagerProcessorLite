package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.domain.entity.ProductJpa;

import java.math.BigDecimal;
import java.util.List;

public interface IStockService {

    record StockDecrementLine(
            String produitId,
            String unite,
            BigDecimal quantite,
            String localisation,
            String origin,
            String referenceId,
            String referenceNumber,
            String factureType,
            String factureNature,
            Boolean tvaApplicable,
            BigDecimal tauxTva,
            String uniteSaisie,
            BigDecimal quantiteSaisie
    ) {
        public StockDecrementLine(String produitId, String unite, BigDecimal quantite) {
            this(produitId, unite, quantite, null, null, null, null, null, null, null, null, null, null);
        }

        public StockDecrementLine(
                String produitId,
                String unite,
                BigDecimal quantite,
                String localisation,
                String origin,
                String referenceId,
                String referenceNumber,
                String factureType,
                String factureNature,
                Boolean tvaApplicable,
                BigDecimal tauxTva
        ) {
            this(produitId, unite, quantite, localisation, origin, referenceId, referenceNumber,
                    factureType, factureNature, tvaApplicable, tauxTva, unite, quantite);
        }
    }

    record StockDeltaLine(
            String produitId,
            String unite,
            BigDecimal quantiteDelta,
            String localisation,
            String origin,
            String referenceId,
            String referenceNumber,
            String factureType,
            String factureNature,
            Boolean tvaApplicable,
            BigDecimal tauxTva,
            String uniteSaisie,
            BigDecimal quantiteSaisie
    ) {
        public StockDeltaLine(String produitId, String unite, BigDecimal quantiteDelta) {
            this(produitId, unite, quantiteDelta, null, null, null, null, null, null, null, null, null, null);
        }

        public StockDeltaLine(
                String produitId,
                String unite,
                BigDecimal quantiteDelta,
                String localisation,
                String origin,
                String referenceId,
                String referenceNumber,
                String factureType,
                String factureNature,
                Boolean tvaApplicable,
                BigDecimal tauxTva
        ) {
            this(produitId, unite, quantiteDelta, localisation, origin, referenceId, referenceNumber,
                    factureType, factureNature, tvaApplicable, tauxTva, unite, quantiteDelta != null ? quantiteDelta.abs() : null);
        }
    }

    void initStock(ProductJpa jpa, CreateProduitRequest request);

    void adjustStock(ProductJpa jpa, AdjustStockRequest request, String userId);

    void decrementStock(String produitId, String unite, Double quantite, String userId);

    void decrementStockBatch(List<StockDecrementLine> lines, String userId);

    void applyStockDeltaBatch(List<StockDeltaLine> lines, String userId);

    List<String> applyStockDeltaBatchAndReturnMovementIds(List<StockDeltaLine> lines, String userId);
}
