package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.inventory.internal.ReadDomain;
import ch.sghaier.mystocky.inventory.internal.ReadDomainType;
import ch.sghaier.mystocky.services.produit.IStockService.StockDecrementLine;
import ch.sghaier.mystocky.services.produit.IStockService.StockDeltaLine;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service("legacyStockCommandService")
@RequiredArgsConstructor
@ReadDomain(ReadDomainType.COMPATIBILITY)
public class StockCommandService {

    private final StockLifecycleCommandService stockLifecycleCommandService;
    private final StockDeltaCommandService stockDeltaCommandService;

    public void initStock(ProductJpa jpa, CreateProduitRequest request) {
        stockLifecycleCommandService.initStock(jpa, request);
    }

    public void adjustStock(ProductJpa jpa, AdjustStockRequest request, String userId) {
        stockLifecycleCommandService.adjustStock(jpa, request, userId);
    }

    public void decrementStock(String produitId, String unite, Double quantite, String userId) {
        stockLifecycleCommandService.decrementStock(produitId, unite, quantite, userId);
    }

    public void decrementStockBatch(List<StockDecrementLine> lines, String userId) {
        stockLifecycleCommandService.decrementStockBatch(lines, userId);
    }

    public void applyStockDeltaBatch(List<StockDeltaLine> lines, String userId) {
        stockDeltaCommandService.applyStockDeltaBatch(lines, userId);
    }

    public List<String> applyStockDeltaBatchAndReturnMovementIds(List<StockDeltaLine> lines, String userId) {
        return stockDeltaCommandService.applyStockDeltaBatchAndReturnMovementIds(lines, userId);
    }
}
