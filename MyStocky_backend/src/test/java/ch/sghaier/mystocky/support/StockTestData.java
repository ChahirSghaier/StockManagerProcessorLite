package ch.sghaier.mystocky.support;

import ch.sghaier.mystocky.dto.produit.ConsistencyReport;
import ch.sghaier.mystocky.dto.produit.RebuildReport;
import ch.sghaier.mystocky.services.produit.StockBalanceRebuildService;
import ch.sghaier.mystocky.services.produit.StockConsistencyChecker;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.stream.Collectors;

import static org.mockito.Mockito.when;

/**
 * Test data builder for stock consistency validation scenarios.
 *
 * <p>Usage:
 * <pre>{@code
 *   StockTestData data = StockTestData.builder()
 *       .product("p1", "SKU-1")
 *       .location("STORE-01")
 *       .balance("p1", "STORE-01", "piece", 10.0)
 *       .movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)
 *       .build();
 *
 *   data.setupMocks(productRepo, locationRepo, balanceRepo, movementRepo);
 *   ConsistencyReport report = checker.check();
 * }</pre>
 */
public final class StockTestData {

    private final List<ProductJpa> products;
    private final List<StockLocationJpa> locations;
    private final List<StockBalanceJpa> balances;
    private final List<StockMovementJpa> movements;

    private StockTestData(List<ProductJpa> products, List<StockLocationJpa> locations,
                          List<StockBalanceJpa> balances, List<StockMovementJpa> movements) {
        this.products = List.copyOf(products);
        this.locations = List.copyOf(locations);
        this.balances = List.copyOf(balances);
        this.movements = List.copyOf(movements);
    }

    public List<ProductJpa> products() { return products; }
    public List<StockLocationJpa> locations() { return locations; }
    public List<StockBalanceJpa> balances() { return balances; }
    public List<StockMovementJpa> movements() { return movements; }

    public void setupMocks(JpaProductRepository productRepo,
                           JpaStockLocationRepository locationRepo,
                           JpaStockBalanceRepository balanceRepo,
                           JpaStockMovementRepository movementRepo) {
        when(productRepo.findAll()).thenReturn(products);
        when(locationRepo.findAll()).thenReturn(locations);
        when(balanceRepo.findAll()).thenReturn(balances);
        when(movementRepo.findAll()).thenReturn(movements);
    }

    public ConsistencyReport check(StockConsistencyChecker checker) {
        return checker.check();
    }

    public ConsistencyReport dryRun(StockConsistencyChecker checker) {
        return checker.dryRunRebuild();
    }

    public RebuildReport rebuild(StockBalanceRebuildService rebuildService) {
        return rebuildService.rebuildAll();
    }

    public static Builder builder() {
        return new Builder();
    }

    public static final class Builder {
        private final List<ProductJpa> products = new ArrayList<>();
        private final List<StockLocationJpa> locations = new ArrayList<>();
        private final List<StockBalanceJpa> balances = new ArrayList<>();
        private final List<StockMovementJpa> movements = new ArrayList<>();

        private Builder() {}

        public Builder product(String id, String sku) {
            ProductJpa p = new ProductJpa();
            p.setId(id);
            p.setSku(sku);
            p.setNom("Product " + id);
            p.setActif(true);
            p.setDateCreation(LocalDateTime.now());
            p.setDateModification(LocalDateTime.now());
            p.setVersion(1);
            return product(p);
        }

        public Builder product(ProductJpa p) {
            products.add(p);
            return this;
        }

        public Builder location(String code) {
            return location(code, "STORE");
        }

        public Builder location(String code, String type) {
            StockLocationJpa l = new StockLocationJpa();
            l.setId("loc-" + code);
            l.setCode(code);
            l.setLabel("Location " + code);
            l.setType(LocationType.valueOf(type));
            l.setActive(true);
            l.setCreatedAt(LocalDateTime.now());
            l.setUpdatedAt(LocalDateTime.now());
            return location(l);
        }

        public Builder location(StockLocationJpa l) {
            locations.add(l);
            return this;
        }

        public Builder balance(String productId, String locationCode, String unit, double qty) {
            StockBalanceJpa b = new StockBalanceJpa();
            b.setId((long) (productId + "|" + locationCode + "|" + unit).hashCode());
            ProductJpa p = products.stream().filter(prod -> prod.getId().equals(productId)).findFirst().orElseGet(() -> {
                ProductJpa tp = new ProductJpa(); tp.setId(productId); return tp;
            });
            b.setProduct(p);
            StockLocationJpa loc = new StockLocationJpa();
            loc.setCode(locationCode);
            b.setLocation(loc);
            b.setCurrentQuantity(qty);
            b.setCreatedAt(LocalDateTime.now());
            b.setUpdatedAt(LocalDateTime.now());
            return balance(b);
        }

        public Builder balance(StockBalanceJpa b) {
            balances.add(b);
            return this;
        }

        public Builder movement(String id, String productId, String type,
                                 String source, String dest, String unit, double qty) {
            return movement(id, productId, type, source, dest, unit, qty, LocalDateTime.now());
        }

        public Builder movement(String id, String productId, String type,
                                 String source, String dest, String unit, double qty,
                                 LocalDateTime timestamp) {
            StockMovementJpa m = new StockMovementJpa();
            m.setId(id);
            ProductJpa p = products.stream().filter(prod -> prod.getId().equals(productId)).findFirst().orElseGet(() -> {
                ProductJpa tp = new ProductJpa(); tp.setId(productId); return tp;
            });
            m.setProduct(p);
            m.setType(type);
            if (source != null) {
                StockLocationJpa srcLoc = new StockLocationJpa();
                srcLoc.setCode(source);
                m.setFromLocation(srcLoc);
            }
            if (dest != null) {
                StockLocationJpa dstLoc = new StockLocationJpa();
                dstLoc.setCode(dest);
                m.setToLocation(dstLoc);
            }
            m.setUnite(unit);
            m.setQuantite(qty);
            m.setTimestamp(timestamp);
            return movement(m);
        }

        public Builder movement(StockMovementJpa m) {
            movements.add(m);
            return this;
        }

        public Builder healthySingleProduct() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p1", "STORE-01", "piece", 10.0)
                    .movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0);
        }

        public Builder withMissingBalance() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0);
        }

        public Builder withWrongQuantity(double current, double expected) {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p1", "STORE-01", "piece", current)
                    .movement("m1", "p1", "IN", null, "STORE-01", "piece", expected);
        }

        public Builder withDuplicateBalance() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p1", "STORE-01", "piece", 5.0)
                    .balance("p1", "STORE-01", "piece", 10.0);
        }

        public Builder withNegativeBalance() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p1", "STORE-01", "piece", -5.0)
                    .movement("m1", "p1", "OUT", "STORE-01", null, "piece", 5.0);
        }

        public Builder withUnknownProduct() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p_unknown", "STORE-01", "piece", 5.0);
        }

        public Builder withLegacyLocationCode() {
            return product("p1", "SKU-1")
                    .location("MAGASIN")
                    .balance("p1", "STORE", "piece", 5.0);
        }

        public Builder withOrphanBalance() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p1", "STORE-01", "piece", 0.0);
        }

        public Builder withQuantityDrift() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p1", "STORE-01", "piece", 5.0)
                    .movement("m1", "p1", "IN", null, "STORE-01", "piece", 20.0);
        }

        public Builder withTransfer() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .location("STORE-02")
                    .balance("p1", "STORE-01", "piece", 3.0)
                    .balance("p1", "STORE-02", "piece", 7.0)
                    .movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)
                    .movement("m2", "p1", "TRANSFER", "STORE-01", "STORE-02", "piece", 7.0);
        }

        public Builder withMultiUnit() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p1", "STORE-01", "piece", 10.0)
                    .balance("p1", "STORE-01", "kg", 5.0)
                    .movement("m1", "p1", "IN", null, "STORE-01", "piece", 10.0)
                    .movement("m2", "p1", "IN", null, "STORE-01", "kg", 5.0);
        }

        public Builder withNonRepairableUnknownProduct() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p_unknown", "STORE-01", "piece", 5.0)
                    .movement("m1", "p_unknown", "IN", null, "STORE-01", "piece", 10.0);
        }

        public Builder withNonRepairableUnknownLocation() {
            return product("p1", "SKU-1")
                    .location("STORE-01")
                    .balance("p1", "UNKNOWN_LOC", "piece", 5.0)
                    .movement("m1", "p1", "IN", null, "UNKNOWN_LOC", "piece", 10.0);
        }

        public StockTestData build() {
            return new StockTestData(products, locations, balances, movements);
        }
    }
}
