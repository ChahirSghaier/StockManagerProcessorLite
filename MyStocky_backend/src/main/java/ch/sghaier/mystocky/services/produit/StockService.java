package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class StockService implements IStockService {

    private final StockCommandService stockCommandService;

    @Override
    public void initStock(ProductJpa jpa, CreateProduitRequest request) {
        stockCommandService.initStock(jpa, request);
    }

    @Override
    public void adjustStock(ProductJpa jpa, AdjustStockRequest request, String userId) {
        stockCommandService.adjustStock(jpa, request, userId);
    }

    @Override
    public void decrementStock(String produitId, String unite, Double quantite, String userId) {
        stockCommandService.decrementStock(produitId, unite, quantite, userId);
    }

    @Override
    public void decrementStockBatch(List<StockDecrementLine> lines, String userId) {
        stockCommandService.decrementStockBatch(lines, userId);
    }

    @Override
    public void applyStockDeltaBatch(List<StockDeltaLine> lines, String userId) {
        stockCommandService.applyStockDeltaBatch(lines, userId);
    }

    @Override
    public List<String> applyStockDeltaBatchAndReturnMovementIds(List<StockDeltaLine> lines, String userId) {
        return stockCommandService.applyStockDeltaBatchAndReturnMovementIds(lines, userId);
    }
}
