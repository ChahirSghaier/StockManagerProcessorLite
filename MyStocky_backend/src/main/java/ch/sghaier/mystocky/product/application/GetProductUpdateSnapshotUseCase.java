package ch.sghaier.mystocky.product.application;

import ch.sghaier.mystocky.product.api.ProductUpdateSnapshot;
import ch.sghaier.mystocky.product.api.ProductUpdateSnapshotPort;
import ch.sghaier.mystocky.product.domain.ProductId;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
public class GetProductUpdateSnapshotUseCase {
    private final ProductUpdateSnapshotPort snapshots;

    public GetProductUpdateSnapshotUseCase(ProductUpdateSnapshotPort snapshots) {
        this.snapshots = snapshots;
    }

    public Optional<ProductUpdateSnapshot> execute(ProductId id) {
        return snapshots.findUpdateSnapshot(id);
    }
}
