package ch.sghaier.mystocky.transfer.internal.immediate;

import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationUsagePolicy;
import ch.sghaier.mystocky.domain.location.MovementContext;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import ch.sghaier.mystocky.transfer.api.immediate.ProductLocationCatalogPort;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferProduct;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.Optional;

@Repository
@RequiredArgsConstructor
public class JpaProductLocationCatalogAdapter implements ProductLocationCatalogPort {
    private final JpaProductRepository products;
    private final JpaStockLocationRepository locations;
    private final ProductJsonParser productJsonParser;

    @Override
    public boolean locationExists(String locationCode) {
        return locations.findByCode(locationCode).isPresent();
    }

    @Override
    public void validateTransferLocations(String sourceLocationCode, String destinationLocationCode) {
        StockLocationJpa source = locations.findByCode(sourceLocationCode).orElse(null);
        StockLocationJpa destination = locations.findByCode(destinationLocationCode).orElse(null);
        LocationUsagePolicy.validateForMovement(source, MovementContext.TRANSFER_SOURCE);
        LocationUsagePolicy.validateForMovement(destination, MovementContext.TRANSFER_DESTINATION);
    }

    @Override
    public Optional<ImmediateTransferProduct> findProduct(String productId) {
        return products.findById(productId).map(product -> {
            Map<String, StockInfo> stock = productJsonParser.parseStock(product);
            if (stock.isEmpty()) {
                throw new IllegalStateException("Product has no stock configuration: " + product.getId());
            }
            String unit = stock.values().iterator().next().getUnite();
            return new ImmediateTransferProduct(product.getId(), product.getSku(), product.getNom(), unit);
        });
    }
}
