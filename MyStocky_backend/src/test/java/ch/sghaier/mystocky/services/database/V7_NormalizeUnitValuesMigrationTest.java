package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import javax.sql.DataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class V7_NormalizeUnitValuesMigrationTest {

    @TempDir
    Path tempDir;

    private DataSource dataSource(Path db) {
        DriverManagerDataSource dataSource = new DriverManagerDataSource();
        dataSource.setDriverClassName("org.sqlite.JDBC");
        dataSource.setUrl("jdbc:sqlite:" + db.toAbsolutePath());
        return dataSource;
    }

    private MigrationRunner runner(Path db) {
        return new MigrationRunner(
                dataSource(db),
                new DatabaseVersionService(),
                List.of(
                        new V1_LegacyStockBalancesPreflightMigration(),
                        new V2_CreateCurrentSchemaMigration(),
                        new V3_LegacySchemaCleanupMigration(),
                        new V4_RemoveWarehouseTableMigration(),
                        new V5_LocationColumnRenameMigration(),
                        new V6_PerformanceIndexesMigration(),
                        new V7_NormalizeUnitValuesMigration(),
                        new V8_LocationDescriptionColumnMigration(),
                        new V9_PurchaseCurrencyMigration(),
                        new V10_SalesLineFinancialSnapshotMigration(),
                        new V11_SourcePurchaseTraceabilityMigration(),
                        new V12_LocationCompositionContractMigration(),
                        new V13_RenameCommercialUnitToBaseUnitMigration(),
                        new V14_AddInvoiceLineCostColumnsMigration(),
                        new V15_LocationStorageAreaMigration(),
                        new V16_CompanyFiscalCountryMigration(),
                        new V17_InvoiceMultiTaxPersistenceMigration(),
                        new V18_ProductTaxCodeMigration(),
                        new V19_SupplierExtendedFieldsMigration(),
                        new V20_SupplierInvoiceIdentityMigration(),
                        new V21_InvoiceGlobalDiscountMigration(),
                        new V22_InvoiceStockExitStateMigration(),
                        new V23_OrderRepositoryTablesMigration(),
                        new V24_PaymentLedgerOperationTypeMigration(),
                        new V25_AgentDailySessionRefundColumnsMigration(),
                        new V26_ImmediateStockTransferOperationsMigration(),
                        new V27_InvoiceReturnStableIdentityMigration(),
                        new V28_StockInitializationOperationsMigration(),
                        new V29_MoneyV2ProductPricingColumnsMigration(),
                        new V30_MoneyV2ProductPricingConstraintsMigration(),
                        new V31_InvoiceExactFinancialSnapshotsMigration(),
                        new V32_PaymentAndReturnExactSnapshotsMigration(),
                        new V33_PurchaseReturnStockTraceabilityMigration(),
                        new V34_InvoiceFinancialCorrectionsMigration(),
                        new V35_InvoiceAndPhysicalReturnSeparationMigration(),
                        new V36_ProcurementTablesMigration(),
                        new V37_ProductUnitPricingMoneyV2Migration(),
                        new V38_CategoryIconMigration(),
                        new V39_ExactInvoiceCostSnapshotsMigration()
                )
        );
    }

    @Test
    void v7NormalizesCaseDuplicateBalancesInLegacyColumnShape() throws Exception {
        Path db = tempDir.resolve("v6-duplicates.db");

        // V7 is tested against its legacy stock_balances column contract. The schema
        // script is the current superset, so reverse only that column rename here;
        // migration-runner compatibility is covered by the dedicated V3/V12/V36 tests.
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            new V2_CreateCurrentSchemaMigration().migrate(connection);
            stmt.executeUpdate("alter table stock_balances rename column base_unit to commercial_unit");
            stmt.executeUpdate("delete from database_version");
            stmt.executeUpdate("insert into database_version(version, updated_at) values (6, datetime('now'))");
        }

        // Inject legacy rows: case-duplicate balances (piece + PIECE), uppercase
        // movement and product units, and duplicate thresholds.
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("DROP INDEX IF EXISTS idx_balances_product_location");

            stmt.executeUpdate("insert into stock_locations(id, code, label, type, active, created_at, updated_at) values "
                    + "('LOC1', 'LOC1', 'Loc 1', 'STORE', 1, datetime('now'), datetime('now'))");
            stmt.executeUpdate("insert into stock_locations(id, code, label, type, active, created_at, updated_at) values "
                    + "('LOC2', 'LOC2', 'Loc 2', 'STORE', 1, datetime('now'), datetime('now'))");

            // product P1 base_unit uppercase, product P2 "PiCe", P3 mixed seaux
            stmt.executeUpdate("insert into products(id, nom, sku, base_unit, actif, date_creation, date_modification) "
                    + "select 'P1', 'Prod 1', 'SKU1', 'PIECE', 1, datetime('now'), datetime('now') "
                    + "where not exists (select 1 from products where id='P1')");
            stmt.executeUpdate("insert into products(id, nom, sku, base_unit, actif, date_creation, date_modification) "
                    + "select 'P2', 'Prod 2', 'SKU2', 'pcs', 1, datetime('now'), datetime('now') "
                    + "where not exists (select 1 from products where id='P2')");
            stmt.executeUpdate("insert into products(id, nom, sku, base_unit, actif, date_creation, date_modification) "
                    + "select 'P3', 'Prod 3', 'SKU3', 'PACKET', 1, datetime('now'), datetime('now') "
                    + "where not exists (select 1 from products where id='P3')");

            // Duplicate balances for same physical key after normalization: "piece" + "PIECE".
            stmt.executeUpdate("insert into stock_balances(id, product_id, location_id, commercial_unit, current_quantity, reserved_quantity, created_at, updated_at) "
                    + "values (1, 'P1', 'LOC1', 'piece', 5.0, 1.0, datetime('now'), datetime('now'))");
            stmt.executeUpdate("insert into stock_balances(id, product_id, location_id, commercial_unit, current_quantity, reserved_quantity, created_at, updated_at) "
                    + "values (2, 'P1', 'LOC1', 'PIECE', 3.0, NULL, datetime('now'), datetime('now'))");

            // Movements: IDs are text
            stmt.executeUpdate("insert into stock_movements(id, product_id, unite, type, quantite, timestamp, sku) "
                    + "select 'M1', 'P1', 'PIECES', 'ENTRY', 2.0, datetime('now'), 'SKU1' "
                    + "where not exists (select 1 from stock_movements where id='M1')");
            stmt.executeUpdate("insert into stock_movements(id, product_id, unite, type, quantite, timestamp, sku) "
                    + "select 'M2', 'P3', 'PAQUET', 'ENTRY', 3.0, datetime('now'), 'SKU3' "
                    + "where not exists (select 1 from stock_movements where id='M2')");

            // product_units
            stmt.executeUpdate("insert into product_units(id, product_id, unit_name, unit_type, min_quantity, sort_order, created_at, updated_at) "
                    + "select 1, 'P1', 'PIECE', 'BASE', 0, 0, datetime('now'), datetime('now') "
                    + "where not exists (select 1 from product_units where id=1)");
            stmt.executeUpdate("insert into product_units(id, product_id, unit_name, unit_type, min_quantity, sort_order, created_at, updated_at) "
                    + "select 2, 'P1', 'CARTON', 'CONV', 0, 1, datetime('now'), datetime('now') "
                    + "where not exists (select 1 from product_units where id=2)");

            // unit_conversion_rules
            stmt.executeUpdate("insert into unit_conversion_rules(id, product_id, from_unit, to_unit, factor) "
                    + "select 1, 'P1', 'CARTON', 'PIECE', 10.0 "
                    + "where not exists (select 1 from unit_conversion_rules where id=1)");

            // thresholds
            stmt.executeUpdate("insert into product_unit_thresholds(product_id, unit, quantite_min, quantite_max, created_at, updated_at) "
                    + "select 'P1', 'piece', 2.0, 50.0, datetime('now'), datetime('now') "
                    + "where not exists (select 1 from product_unit_thresholds where product_id='P1' and unit='piece')");
            stmt.executeUpdate("insert into product_unit_thresholds(product_id, unit, quantite_min, quantite_max, created_at, updated_at) "
                    + "select 'P1', 'PIECE', 3.0, 40.0, datetime('now'), datetime('now') "
                    + "where not exists (select 1 from product_unit_thresholds where product_id='P1' and unit='PIECE')");
        }

        try (Connection connection = dataSource(db).getConnection()) {
            new V7_NormalizeUnitValuesMigration().migrate(connection);
        }

        // Assert the V7 transformation. Later versions are qualified by migration-runner tests.
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            // No simultaneous piece / PIECE for same physical key: only one row left.
            assertEquals(1, count(stmt, "select count(*) from stock_balances where product_id='P1' and location_id='LOC1'"));
            try (ResultSet rs = stmt.executeQuery(
                    "select commercial_unit, current_quantity, reserved_quantity from stock_balances "
                            + "where product_id='P1' and location_id='LOC1'")) {
                assertTrue(rs.next());
                assertEquals("piece", rs.getString("commercial_unit"));
                assertEquals(8.0, rs.getDouble("current_quantity"), 0.001);
                assertEquals(1.0, rs.getDouble("reserved_quantity"), 0.001);
            }

            // Movements normalized (exact match; SQLite LIKE is case-insensitive so compare exact)
            assertEquals(0, count(stmt, "select count(*) from stock_movements where unite != lower(unite)"));
            assertEquals(0, count(stmt, "select count(*) from stock_movements where unite = 'PAQUET'"));
            assertEquals("piece", scalarText(stmt, "select unite from stock_movements where id='M1'"));
            assertEquals("packet", scalarText(stmt, "select unite from stock_movements where id='M2'"));

            // Products base_unit normalized
            assertEquals("piece", scalarText(stmt, "select base_unit from products where id='P1'"));
            assertEquals("piece", scalarText(stmt, "select base_unit from products where id='P2'"));
            assertEquals("packet", scalarText(stmt, "select base_unit from products where id='P3'"));

            // product_units normalized
            assertEquals("piece", scalarText(stmt, "select unit_name from product_units where id=1"));
            assertEquals("carton", scalarText(stmt, "select unit_name from product_units where id=2"));

            // rules normalized
            assertEquals("carton", scalarText(stmt, "select from_unit from unit_conversion_rules where id=1"));
            assertEquals("piece", scalarText(stmt, "select to_unit from unit_conversion_rules where id=1"));

            // thresholds: two case-variants must be collapsed into one canonical row
            assertEquals(1, count(stmt, "select count(*) from product_unit_thresholds where product_id='P1'"));
            assertEquals(2.0, scalarDouble(stmt, "select quantite_min from product_unit_thresholds where product_id='P1'"), 0.001);
        }

        assertTrue(Files.exists(db));
        assertFalse(hasDuplicateCaseBalances(db, "P1", "LOC1"));
    }

    @Test
    void v7IsIdempotentOnAlreadyNormalizedData() throws Exception {
        Path db = tempDir.resolve("v7-idempotent.db");
        runner(db).migrateIfNeeded();

        MigrationRunResult second = runner(db).migrateIfNeeded();
        assertFalse(second.migrationPerformed());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, second.finalVersion());
    }

    @Test
    void realBackendDatabaseCopyUpgradesToV7PreservingData() throws Exception {
        Path realSource = java.nio.file.Paths.get("smplite.db").toAbsolutePath();
        if (!Files.exists(realSource)) {
            return;
        }
        Path db = tempDir.resolve("real-backend-copy.db");
        Files.copy(realSource, db);

        Double expectedCurrentQuantity = null;
        Double expectedReservedQuantity = null;
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select current_quantity, reserved_quantity from stock_balances where product_id = "
                             + "'afca1b26-ee92-4f67-83d6-27ab3e2eb109'")) {
            if (rs.next()) {
                expectedCurrentQuantity = rs.getDouble("current_quantity");
                expectedReservedQuantity = rs.getDouble("reserved_quantity");
            }
        }

        MigrationRunResult result = runner(db).migrateIfNeeded();

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, count(stmt, "select max(version) from database_version"));
            // No uppercase units anywhere after migration.
            assertEquals(0, count(stmt, "select count(*) from stock_balances where base_unit != lower(base_unit)"));
            assertEquals(0, count(stmt, "select count(*) from stock_movements where unite != lower(unite)"));
            assertEquals(0, count(stmt, "select count(*) from products where base_unit != lower(base_unit)"));
            // Balance qty preserved.
            if (expectedCurrentQuantity != null) {
                try (ResultSet rs = stmt.executeQuery(
                        "select current_quantity, reserved_quantity from stock_balances where product_id = "
                                + "'afca1b26-ee92-4f67-83d6-27ab3e2eb109'")) {
                    assertTrue(rs.next());
                    assertEquals(expectedCurrentQuantity, rs.getDouble("current_quantity"), 0.001);
                    assertEquals(expectedReservedQuantity, rs.getDouble("reserved_quantity"), 0.001);
                }
            }
        }
    }

    private boolean hasDuplicateCaseBalances(Path db, String productId, String locationId) throws Exception {
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select count(*) from stock_balances where product_id='" + productId + "' and location_id='" + locationId + "'")) {
            return rs.next() && rs.getInt(1) > 1;
        }
    }

    private int count(Statement stmt, String sql) throws Exception {
        try (ResultSet rs = stmt.executeQuery(sql)) {
            return rs.next() ? rs.getInt(1) : 0;
        }
    }

    private String scalarText(Statement stmt, String sql) throws Exception {
        try (ResultSet rs = stmt.executeQuery(sql)) {
            return rs.next() ? rs.getString(1) : null;
        }
    }

    private double scalarDouble(Statement stmt, String sql) throws Exception {
        try (ResultSet rs = stmt.executeQuery(sql)) {
            return rs.next() ? rs.getDouble(1) : 0.0;
        }
    }
}
