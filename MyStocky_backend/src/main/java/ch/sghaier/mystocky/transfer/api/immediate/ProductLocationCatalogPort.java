package ch.sghaier.mystocky.transfer.api.immediate;

import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferProduct;

import java.util.Optional;

public interface ProductLocationCatalogPort {
    boolean locationExists(String locationCode);
    void validateTransferLocations(String sourceLocationCode, String destinationLocationCode);
    Optional<ImmediateTransferProduct> findProduct(String productId);
}
