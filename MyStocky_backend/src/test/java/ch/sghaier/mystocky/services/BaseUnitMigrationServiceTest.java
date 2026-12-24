package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BaseUnitMigrationServiceTest {
    @Mock private JpaProductRepository products;
    @Mock private JpaProductUnitRepository productUnits;
    @Mock private JpaStockBalanceRepository balances;
    @Mock private JpaStockMovementRepository movements;

    private BaseUnitMigrationService migration;

    @BeforeEach
    void setUp() {
        migration = new BaseUnitMigrationService(
                products, productUnits, balances, movements, new ObjectMapper());
    }

    @Test
    void migratesAProductWithoutAnyStockHistoryWhenUnitSourcesAgree() throws Exception {
        ProductJpa product = product("piece", null, """
                {"unitSystem":{"baseUnit":"carton","rules":[]}}
                """);
        ProductUnitJpa baseUnit = productUnit(product, "carton", 0);
        when(products.findAll()).thenReturn(List.of(product));
        when(productUnits.findByProduct_Id(product.getId())).thenReturn(List.of(baseUnit));
        when(balances.findByProduct_Id(product.getId())).thenReturn(List.of());
        when(movements.existsByProduct_Id(product.getId())).thenReturn(false);

        BaseUnitMigrationService.MigrationResult result = migration.migrateBaseUnits();

        assertEquals(new BaseUnitMigrationService.MigrationResult(1, 0, 0, 0), result);
        assertEquals("carton", product.getBaseUnit());
        verify(products).save(product);
    }

    @Test
    void skipsChangingTheProductBaseWhenAnyBalanceOrMovementExists() throws Exception {
        ProductJpa product = product("piece", null, """
                {"unitSystem":{"baseUnit":"carton","rules":[]}}
                """);
        when(products.findAll()).thenReturn(List.of(product));
        when(productUnits.findByProduct_Id(product.getId())).thenReturn(List.of());
        when(balances.findByProduct_Id(product.getId())).thenReturn(List.of(new StockBalanceJpa()));

        BaseUnitMigrationService.MigrationResult result = migration.migrateBaseUnits();

        assertEquals(new BaseUnitMigrationService.MigrationResult(0, 0, 1, 0), result);
        assertEquals("piece", product.getBaseUnit());
        verify(products, never()).save(any(ProductJpa.class));
    }

    @Test
    void skipsChangingTheProductBaseWhenMovementsExistEvenWithoutBalanceRows() throws Exception {
        ProductJpa product = product("piece", null, """
                {"unitSystem":{"baseUnit":"carton","rules":[]}}
                """);
        when(products.findAll()).thenReturn(List.of(product));
        when(productUnits.findByProduct_Id(product.getId())).thenReturn(List.of());
        when(balances.findByProduct_Id(product.getId())).thenReturn(List.of());
        when(movements.existsByProduct_Id(product.getId())).thenReturn(true);

        BaseUnitMigrationService.MigrationResult result = migration.migrateBaseUnits();

        assertEquals(new BaseUnitMigrationService.MigrationResult(0, 0, 1, 0), result);
        assertEquals("piece", product.getBaseUnit());
    }

    @Test
    void reportsConflictingLegacyAndAttributeUnitsWithoutSelectingEither() throws Exception {
        ProductJpa product = product("piece", "palette", """
                {"unitSystem":{"baseUnit":"carton","rules":[]}}
                """);
        when(products.findAll()).thenReturn(List.of(product));

        BaseUnitMigrationService.MigrationResult result = migration.migrateBaseUnits();

        assertEquals(new BaseUnitMigrationService.MigrationResult(0, 0, 0, 1), result);
        assertEquals("piece", product.getBaseUnit());
        verifyNoInteractions(balances, movements);
    }

    @Test
    void reportsConflictingProductUnitRowsWithoutChangingTheBase() throws Exception {
        ProductJpa product = product("piece", null, """
                {"unitSystem":{"baseUnit":"carton","rules":[]}}
                """);
        when(products.findAll()).thenReturn(List.of(product));
        when(productUnits.findByProduct_Id(product.getId()))
                .thenReturn(List.of(productUnit(product, "piece", 0), productUnit(product, "carton", 1)));

        BaseUnitMigrationService.MigrationResult result = migration.migrateBaseUnits();

        assertEquals(new BaseUnitMigrationService.MigrationResult(0, 0, 0, 1), result);
        assertEquals("piece", product.getBaseUnit());
        verifyNoInteractions(balances, movements);
    }

    @Test
    void keepsAnAlreadyMatchingLegacyProductUnchanged() {
        ProductJpa product = product("piece", "piece", null);
        when(products.findAll()).thenReturn(List.of(product));

        BaseUnitMigrationService.MigrationResult result = migration.migrateBaseUnits();

        assertEquals(new BaseUnitMigrationService.MigrationResult(0, 1, 0, 0), result);
        assertEquals("piece", product.getBaseUnit());
    }

    private ProductJpa product(String baseUnit, String legacyUnitSystem, String attributes) {
        ProductJpa product = new ProductJpa();
        product.setId("P-MIGRATION");
        product.setBaseUnit(baseUnit);
        product.setUnitSystem(legacyUnitSystem);
        product.setAttributs(attributes);
        return product;
    }

    private ProductUnitJpa productUnit(ProductJpa product, String unit, int order) {
        ProductUnitJpa row = new ProductUnitJpa();
        row.setProduct(product);
        row.setUnitName(unit);
        row.setSortOrder(order);
        return row;
    }
}
