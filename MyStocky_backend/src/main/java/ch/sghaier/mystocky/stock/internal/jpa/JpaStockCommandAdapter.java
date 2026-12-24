package ch.sghaier.mystocky.stock.internal.jpa;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.stock.api.StockCommandPersistencePort;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
@Profile({"jpa", "test"})
public class JpaStockCommandAdapter implements StockCommandPersistencePort {
    private final JpaProductRepository products;
    private final JpaStockLocationRepository locations;
    private final JpaStockBalanceRepository balances;
    private final JpaStockMovementRepository movements;

    public JpaStockCommandAdapter(JpaProductRepository products,
                                  JpaStockLocationRepository locations,
                                  JpaStockBalanceRepository balances,
                                  JpaStockMovementRepository movements) {
        this.products = products;
        this.locations = locations;
        this.balances = balances;
        this.movements = movements;
    }

    @Override
    public void lockProductForUpdate(String productId) {
        products.lockProductRowForUpdate(productId);
    }

    @Override
    public Optional<ProductRef> findProduct(String productId) {
        return products.findById(productId).map(product -> new ProductRef(product.getId(), product.getSku()));
    }

    @Override
    public boolean locationExists(String locationCode) {
        return locations.findByCode(locationCode).isPresent();
    }

    @Override
    public Optional<MovementSnapshot> findMovementByIdempotencyKey(String idempotencyKey) {
        return movements.findByIdempotencyKey(idempotencyKey)
                .map(movement -> new MovementSnapshot(movement.getId(), movement.getQuantite(),
                        movement.getUnite(), movement.getUserId()));
    }

    @Override
    public Optional<BalanceState> findBalance(String productId, String locationCode) {
        return balances.findByProductIdAndLocationCode(productId, locationCode).map(this::toState);
    }

    @Override
    public BalanceState saveBalance(BalanceState state) {
        StockBalanceJpa entity = state.id() == null
                ? new StockBalanceJpa()
                : balances.findById(state.id()).orElseGet(StockBalanceJpa::new);
        entity.setProduct(products.getReferenceById(state.productId()));
        entity.setLocation(locations.findByCode(state.locationCode())
                .orElseThrow(() -> new IllegalArgumentException("Unknown location: " + state.locationCode())));
        entity.setBaseUnit(state.baseUnit());
        entity.setCurrentQuantity(state.currentQuantity());
        entity.setReservedQuantity(state.reservedQuantity());
        entity.setLastMovementTimestamp(state.lastMovementAt());
        entity.setCreatedAt(state.createdAt());
        entity.setUpdatedAt(state.updatedAt());
        return toState(balances.save(entity));
    }

    @Override
    public String saveMovement(MovementWrite movement) {
        StockMovementJpa entity = new StockMovementJpa();
        entity.setId(movement.id());
        entity.setProduct(products.getReferenceById(movement.productId()));
        entity.setSku(movement.sku());
        entity.setType(movement.type());
        entity.setFromLocation(resolveLocation(movement.fromLocationCode()));
        entity.setToLocation(resolveLocation(movement.toLocationCode()));
        entity.setQuantite(movement.quantity());
        entity.setUnite(movement.unit());
        entity.setUnitCode(movement.unit());
        entity.setUniteSaisie(movement.enteredUnit());
        entity.setQuantiteSaisie(movement.enteredQuantity());
        entity.setQuantiteConvertie(movement.convertedQuantity());
        entity.setOrigin(movement.origin());
        entity.setOriginType(movement.originType());
        entity.setOriginId(movement.originId());
        entity.setReferenceId(movement.referenceId());
        entity.setReferenceNumber(movement.referenceNumber());
        entity.setNotes(movement.notes());
        entity.setIdempotencyKey(movement.idempotencyKey());
        entity.setTimestamp(movement.timestamp());
        entity.setUserId(movement.userId());
        return movements.save(entity).getId();
    }

    private StockLocationJpa resolveLocation(String code) {
        return code == null || code.isBlank() ? null : locations.findByCode(code).orElse(null);
    }

    private BalanceState toState(StockBalanceJpa entity) {
        return new BalanceState(entity.getId(), entity.getProductId(), entity.getLocationCode(),
                entity.getBaseUnit(), entity.getCurrentQuantity(), entity.getReservedQuantity(),
                entity.getLastMovementTimestamp(), entity.getCreatedAt(), entity.getUpdatedAt());
    }
}
