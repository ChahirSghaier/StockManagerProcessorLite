package ch.sghaier.mystocky.services.dashboard;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DashboardStockQueryService {

    private static final int MAX_DASHBOARD_PRODUCTS = 5000;
    private static final BigDecimal DEFAULT_COST_RATIO = new BigDecimal("0.70");

    private final JpaProductRepository jpaProductRepository;
    private final JpaStockBalanceRepository stockBalanceRepository;

    public List<ProductJpa> loadProductsForDashboard() {
        return jpaProductRepository.findDashboardWindow(
                PageRequest.of(0, MAX_DASHBOARD_PRODUCTS,
                        Sort.by(Sort.Direction.DESC, "dateModification", "dateCreation"))
        ).getContent();
    }

    public Map<String, Double> loadStockQuantities(List<ProductJpa> products) {
        if (products.isEmpty()) return Map.of();
        List<String> ids = products.stream().map(ProductJpa::getId).toList();
        List<StockBalanceJpa> balances = stockBalanceRepository.findByProduct_IdIn(ids);
        Map<String, Double> stockMap = new HashMap<>();
        for (StockBalanceJpa b : balances) {
            if (b.getProduct() == null) continue;
            String pid = b.getProduct().getId();
            double qty = b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0d;
            stockMap.merge(pid, qty, Double::sum);
        }
        return stockMap;
    }

    public BigDecimal calculateTotalStockValue(List<ProductJpa> activeProducts, Map<String, Double> stockByProductId) {
        return activeProducts.stream()
                .map(product -> {
                    BigDecimal purchasePrice = resolvePurchasePrice(product);
                    BigDecimal stockQty = BigDecimal.valueOf(stockByProductId.getOrDefault(product.getId(), 0d));
                    return purchasePrice.multiply(stockQty);
                })
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal sumProductStockQuantity(ProductJpa product, Map<String, Double> stockByProductId) {
        if (product == null) return BigDecimal.ZERO;
        return BigDecimal.valueOf(stockByProductId.getOrDefault(product.getId(), 0d));
    }

    public Map<String, ProductJpa> indexProductsById(List<ProductJpa> products) {
        Map<String, ProductJpa> index = new LinkedHashMap<>();
        for (ProductJpa product : products) {
            if (product != null && product.getId() != null) {
                index.put(product.getId(), product);
            }
        }
        return index;
    }

    public boolean isActiveProduct(ProductJpa product) {
        return product != null && !Boolean.FALSE.equals(product.getActif());
    }

    public BigDecimal resolveUnitMargin(ProductJpa product) {
        BigDecimal salePrice = resolveSalePrice(product);
        BigDecimal purchasePrice = resolvePurchasePrice(product);
        return salePrice.subtract(purchasePrice).max(BigDecimal.ZERO);
    }

    public BigDecimal resolveSalePrice(ProductJpa product) {
        if (product == null || product.getPrixVente() == null) return BigDecimal.ZERO;
        return product.getPrixVente().max(BigDecimal.ZERO);
    }

    public BigDecimal resolvePurchasePrice(ProductJpa product) {
        if (product == null || product.getPrixAchat() == null) return BigDecimal.ZERO;
        return product.getPrixAchat().max(BigDecimal.ZERO);
    }

    public BigDecimal resolveEffectiveUnitCost(ProductJpa product, BigDecimal fallbackSalePrice) {
        BigDecimal purchasePrice = resolvePurchasePrice(product);
        if (purchasePrice.compareTo(BigDecimal.ZERO) > 0) return purchasePrice;
        if (fallbackSalePrice != null && fallbackSalePrice.compareTo(BigDecimal.ZERO) > 0) {
            return fallbackSalePrice.multiply(DEFAULT_COST_RATIO);
        }
        return BigDecimal.ZERO;
    }

    public LocalDateTime resolveProductActivityTimestamp(ProductJpa product) {
        if (product == null) return null;
        if (product.getDateModification() != null) return product.getDateModification();
        if (product.getDateCreation() != null) return product.getDateCreation();
        return null;
    }
}
