package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.dto.stock.InventoryLineResponse;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class InventoryQueryService {

    private final JpaStockLocationRepository stockLocationRepository;
    private final JpaStockBalanceRepository stockBalanceRepository;
    private final ProductJsonParser productJsonParser;

    public List<InventoryLineResponse> getInventory(String locationId) {
        StockLocationJpa location = stockLocationRepository.findByCode(locationId)
                .orElseThrow(() -> new NotFoundException("Location not found: " + locationId));

        List<StockBalanceJpa> balances = stockBalanceRepository.findByLocationCode(location.getCode());

        return balances.stream()
                .filter(b -> b.getCurrentQuantity() != null && b.getCurrentQuantity() > 0
                        || b.getProduct() != null)
                .map(this::toLine)
                .toList();
    }

    private InventoryLineResponse toLine(StockBalanceJpa balance) {
        var product = balance.getProduct();
        BigDecimal qty = balance.getCurrentQuantity() != null
                ? BigDecimal.valueOf(balance.getCurrentQuantity())
                : BigDecimal.ZERO;
        String unit = resolveUnit(product);
        return InventoryLineResponse.builder()
                .productId(product.getId())
                .sku(product.getSku())
                .label(product.getNom())
                .expectedQuantity(qty)
                .unit(unit)
                .build();
    }

    private String resolveUnit(ch.sghaier.mystocky.domain.entity.ProductJpa product) {
        Map<String, StockInfo> stock = productJsonParser.parseStock(product);
        if (!stock.isEmpty()) {
            return stock.values().iterator().next().getUnite();
        }
        return "piece";
    }
}
