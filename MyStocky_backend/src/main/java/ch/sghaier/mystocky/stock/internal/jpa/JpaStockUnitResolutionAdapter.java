package ch.sghaier.mystocky.stock.internal.jpa;

import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.stock.api.StockUnitResolutionPort;
import ch.sghaier.mystocky.services.produit.ProductStockView;
import ch.sghaier.mystocky.services.produit.StockUnitConverter;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
@Profile({"jpa", "test"})
public class JpaStockUnitResolutionAdapter implements StockUnitResolutionPort {
    private final JpaProductRepository products;
    private final StockUnitConverter converter;

    public JpaStockUnitResolutionAdapter(JpaProductRepository products, StockUnitConverter converter) {
        this.products = products;
        this.converter = converter;
    }

    @Override
    public ResolvedQuantity resolve(String productId, String requestedUnit, double quantity) {
        var product = products.findById(productId)
                .orElseThrow(() -> new IllegalArgumentException("Unknown product: " + productId));
        StockUnitConverter.ResolvedStockUnit resolved = converter.resolveToExistingStockUnitOrThrow(
                ProductStockView.fromProductJpa(product), requestedUnit);
        return new ResolvedQuantity(
                resolved.resolvedUnit(),
                resolved.convert(BigDecimal.valueOf(quantity)).doubleValue(),
                resolved.convertedByRule());
    }
}
