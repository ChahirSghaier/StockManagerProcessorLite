package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import javax.sql.DataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SQLiteSchemaMigrationRunnerTest {

    @TempDir
    Path tempDir;

    @Test
    void freshInstallCreatesLatestSchemaAndSecondRunIsNoOp() throws Exception {
        Path db = tempDir.resolve("fresh.db");

        MigrationRunResult firstRun = runner(db).migrateIfNeeded();

        assertTrue(Files.exists(db));
        assertEquals(0, firstRun.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, firstRun.finalVersion());
        assertEquals(versionsFrom(1), firstRun.appliedVersions());
        assertTrue(columnExists(db, "products", "pricing_schema_version"));
        assertTrue(columnExists(db, "products", "prix_achat_minor"));
        assertTrue(columnExists(db, "products", "prix_achat_currency"));
        assertTrue(columnExists(db, "products", "prix_achat_scale"));
        assertTrue(columnExists(db, "products", "prix_achat_basis"));
        assertTrue(columnExists(db, "products", "prix_achat_scale_policy"));
        assertTrue(columnExists(db, "products", "prix_vente_minor"));
        assertTrue(columnExists(db, "products", "prix_vente_currency"));
        assertTrue(columnExists(db, "products", "prix_vente_scale"));
        assertTrue(columnExists(db, "products", "prix_vente_basis"));
        assertTrue(columnExists(db, "products", "prix_vente_scale_policy"));
        assertTrue(columnExists(db, "products", "unit_pricing_schema_version"));
        assertTrue(tableExists(db, "product_unit_pricing"));
        assertTrue(columnExists(db, "categories", "icon"));
        assertTrue(indexExists(db, "idx_product_unit_pricing_product"));
        assertTrue(triggerExists(db, "trg_products_money_v2_insert"));
        assertTrue(triggerExists(db, "trg_products_money_v2_update"));
        assertTrue(triggerExists(db, "trg_products_money_v2_legacy_update"));
        assertTrue(columnExists(db, "stock_balances", "base_unit"));
        assertTrue(columnExists(db, "stock_locations", "kind"));
        assertTrue(columnExists(db, "stock_locations", "description"));
        assertTrue(columnExists(db, "purchase_orders", "currency"));
        assertTrue(columnExists(db, "invoice_lines", "net_ht"));
        assertTrue(columnExists(db, "invoice_lines", "total_ttc"));
        assertTrue(columnExists(db, "invoice_lines", "source_purchase_invoice_id"));
        assertTrue(columnExists(db, "invoice_lines", "remise_type"));
        assertTrue(columnExists(db, "invoice_lines", "remise_valeur"));
        assertTrue(columnExists(db, "invoice_lines", "discount_amount"));
        assertTrue(columnExists(db, "invoices", "remise_globale"));
        assertTrue(columnExists(db, "invoices", "stock_exit_processed"));
        assertTrue(columnExists(db, "payment_ledger", "operation_type"));
        assertTrue(columnExists(db, "payment_ledger", "amount_exact"));
        assertTrue(columnExists(db, "invoice_payments", "montant_exact"));
        assertTrue(columnExists(db, "invoice_returns", "montant_ttc_retour_exact"));
        assertTrue(columnExists(db, "agent_daily_sessions", "refund_count"));
        assertTrue(columnExists(db, "agent_daily_sessions", "total_refund_amount"));
        assertTrue(columnExists(db, "invoice_returns", "return_id"));
        assertTrue(columnExists(db, "invoice_returns", "line_index"));
        assertTrue(columnExists(db, "invoice_returns", "stock_movement_id"));
        assertTrue(columnExists(db, "invoice_returns", "cancellation_movement_id"));
        assertTrue(columnExists(db, "invoice_returns", "stock_movement_applied"));
        assertTrue(columnExists(db, "return_order_lines", "source_invoice_return_id"));
        assertTrue(indexExists(db, "idx_return_order_lines_invoice_return"));
        assertTrue(indexExists(db, "idx_invoice_returns_return_id"));
        assertTrue(tableExists(db, "return_orders"));
        assertTrue(tableExists(db, "return_order_lines"));
        assertTrue(tableExists(db, "sales_orders"));
        assertTrue(tableExists(db, "sales_order_lines"));
        assertTrue(tableExists(db, "transfer_orders"));
        assertTrue(tableExists(db, "transfer_order_lines"));
        assertTrue(tableExists(db, "procurement_suppliers"));
        assertTrue(tableExists(db, "purchase_orders"));
        assertTrue(tableExists(db, "purchase_order_lines"));
        assertTrue(tableExists(db, "immediate_stock_transfer_operations"));
        assertTrue(tableExists(db, "stock_initialization_operations"));
        assertTrue(tableExists(db, "invoice_financial_corrections"));
        assertTrue(indexExists(db, "idx_invoice_financial_corrections_invoice_created"));
        assertTrue(indexExists(db, "idx_balances_product_location"));
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, currentVersion(db));

        MigrationRunResult secondRun = runner(db).migrateIfNeeded();

        assertFalse(secondRun.migrationPerformed());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, secondRun.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, secondRun.finalVersion());
    }

    @Test
    void v36CreatesMissingProcurementTablesOnVersion35DatabaseAndPreservesExistingRows() throws Exception {
        Path db = tempDir.resolve("v35-missing-procurement.db");
        runner(db).migrateIfNeeded();

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("CREATE TABLE migration_preservation_probe (id TEXT PRIMARY KEY, value TEXT NOT NULL)");
            stmt.executeUpdate("INSERT INTO migration_preservation_probe(id, value) VALUES ('keep', 'unchanged')");
            stmt.executeUpdate("DROP TABLE purchase_order_lines");
            stmt.executeUpdate("DROP TABLE purchase_orders");
            stmt.executeUpdate("DROP TABLE procurement_suppliers");
            new DatabaseVersionService().markApplied(connection, 35);
        }

        MigrationRunResult upgrade = runner(db).migrateIfNeeded();

        assertEquals(35, upgrade.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, upgrade.finalVersion());
        assertEquals(versionsFrom(36), upgrade.appliedVersions());
        assertTrue(tableExists(db, "procurement_suppliers"));
        assertTrue(tableExists(db, "purchase_orders"));
        assertTrue(tableExists(db, "purchase_order_lines"));
        assertTrue(columnExists(db, "procurement_suppliers", "matricule_fiscal"));
        assertTrue(columnExists(db, "procurement_suppliers", "contact_email"));
        assertTrue(columnExists(db, "procurement_suppliers", "phone"));
        assertTrue(columnExists(db, "purchase_orders", "currency"));
        assertTrue(columnExists(db, "purchase_order_lines", "unit_price_ht"));
        assertTrue(columnExists(db, "purchase_order_lines", "total_ttc"));

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "SELECT value FROM migration_preservation_probe WHERE id = 'keep'")) {
            assertTrue(rs.next());
            assertEquals("unchanged", rs.getString(1));
        }

        MigrationRunResult secondRun = runner(db).migrateIfNeeded();
        assertFalse(secondRun.migrationPerformed());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, secondRun.finalVersion());
    }

    @Test
    void v27BackfillsStableReturnIdsAndPreservesThemOnRerun() throws Exception {
        Path db = tempDir.resolve("v27-return-identities.db");
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("create table invoice_returns (id integer primary key, invoice_id text not null)");
            stmt.executeUpdate("insert into invoice_returns(id, invoice_id) values (41, 'legacy-invoice-1')");
            stmt.executeUpdate("insert into invoice_returns(id, invoice_id) values (42, 'legacy-invoice-2')");
            new V27_InvoiceReturnStableIdentityMigration().migrate(connection);
        }

        assertEquals("LEGACY-RETURN-41", returnId(db, 41));
        assertEquals("LEGACY-RETURN-42", returnId(db, 42));
        assertTrue(indexExists(db, "idx_invoice_returns_return_id"));

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("update invoice_returns set return_id = 'kept-public-id' where id = 41");
            new V27_InvoiceReturnStableIdentityMigration().migrate(connection);
        }

        assertEquals("kept-public-id", returnId(db, 41));
        assertEquals("LEGACY-RETURN-42", returnId(db, 42));
    }

    @Test
    void v35PreservesLegacyReturnMovementsWithoutReplayingStockAndIsIdempotent() throws Exception {
        Path db = tempDir.resolve("v34-return-stock-history.db");
        runner(db).migrateIfNeeded();

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("drop index idx_return_order_lines_invoice_return");
            stmt.executeUpdate("alter table invoice_returns drop column stock_movement_applied");
            stmt.executeUpdate("alter table return_order_lines drop column source_invoice_return_id");
            stmt.executeUpdate("insert into invoice_returns(id, return_id, stock_movement_id, invoice_id) "
                    + "values (41, 'legacy-return-41', 'legacy-movement-41', 'legacy-invoice-1')");
            stmt.executeUpdate("insert into return_orders(id, status, direction, location_code, created_at) "
                    + "values ('legacy-order-1', 'COMPLETED', 'CUSTOMER_RETURN', 'STORE-1', '2026-10-01')");
            stmt.executeUpdate("insert into return_order_lines(id, return_order_id, line_order, product_id, unit, quantity) "
                    + "values ('legacy-line-1', 'legacy-order-1', 0, 'product-1', 'PIECE', 2)");
            stmt.executeUpdate("insert into stock_movements(id, product_id, type, quantite, timestamp, unite) "
                    + "values ('legacy-movement-41', 'product-1', 'ENTRY', 5, '2026-10-01', 'PIECE')");
            new DatabaseVersionService().markApplied(connection, 34);
        }

        MigrationRunResult upgrade = runner(db).migrateIfNeeded();
        assertEquals(34, upgrade.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, upgrade.finalVersion());
        assertEquals(versionsFrom(35), upgrade.appliedVersions());

        MigrationRunResult secondRun = runner(db).migrateIfNeeded();
        assertFalse(secondRun.migrationPerformed());

        assertTrue(indexExists(db, "idx_return_order_lines_invoice_return"));
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select return_id, stock_movement_id, stock_movement_applied "
                             + "from invoice_returns where id = 41")) {
            assertTrue(rs.next());
            assertEquals("legacy-return-41", rs.getString("return_id"));
            assertEquals("legacy-movement-41", rs.getString("stock_movement_id"));
            assertEquals(1, rs.getInt("stock_movement_applied"));
        }
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select source_invoice_return_id from return_order_lines where id = 'legacy-line-1'")) {
            assertTrue(rs.next());
            assertNull(rs.getString("source_invoice_return_id"));
        }
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select count(*) from stock_movements")) {
            assertTrue(rs.next());
            assertEquals(1, rs.getInt(1));
        }
    }

    @Test
    void v22UpgradeToV35PreservesLegacyRowsAndAddsCurrentColumnsAndTablesIdempotently() throws Exception {
        Path db = tempDir.resolve("v22-to-v27.db");
        runner(db).migrateIfNeeded();

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("drop table return_order_lines");
            stmt.executeUpdate("drop table return_orders");
            stmt.executeUpdate("drop table sales_order_lines");
            stmt.executeUpdate("drop table sales_orders");
            stmt.executeUpdate("drop table transfer_order_lines");
            stmt.executeUpdate("drop table transfer_orders");
            stmt.executeUpdate("drop table immediate_stock_transfer_operations");
            stmt.executeUpdate("insert into purchase_orders(id, supplier_id, location_code, currency, status, "
                + "created_at, created_by) values ('legacy-po', 'legacy-supplier', 'STORE-1', 'TND', "
                + "'APPROVED', '2026-09-01 10:00:00', 'legacy-user')");
            stmt.executeUpdate("insert into purchase_order_lines(id, purchase_order_id, product_id, unit, "
                + "ordered_quantity, received_quantity, status, unit_price_ht) values "
                + "('legacy-line', 'legacy-po', 'legacy-product', 'CARTON', 12, 4, 'PARTIAL', 25.0000)");
        }
        try (Connection connection = dataSource(db).getConnection()) {
            new DatabaseVersionService().markApplied(connection, 22);
        }

        MigrationRunResult upgrade = runner(db).migrateIfNeeded();

        assertEquals(22, upgrade.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, upgrade.finalVersion());
        assertEquals(versionsFrom(23), upgrade.appliedVersions());
        assertTrue(tableExists(db, "invoice_financial_corrections"));
        assertTrue(indexExists(db, "idx_invoice_financial_corrections_invoice_created"));
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, currentVersion(db));
        assertTrue(columnExists(db, "payment_ledger", "operation_type"));
        assertTrue(tableExists(db, "return_orders"));
        assertTrue(tableExists(db, "return_order_lines"));
        assertTrue(tableExists(db, "sales_orders"));
        assertTrue(tableExists(db, "sales_order_lines"));
        assertTrue(tableExists(db, "transfer_orders"));
        assertTrue(tableExists(db, "transfer_order_lines"));
        assertTrue(tableExists(db, "immediate_stock_transfer_operations"));
        assertTrue(tableExists(db, "stock_initialization_operations"));

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select supplier_id, location_code, currency, status, created_by "
                 + "from purchase_orders where id = 'legacy-po'")) {
            assertTrue(rs.next());
            assertEquals("legacy-supplier", rs.getString("supplier_id"));
            assertEquals("STORE-1", rs.getString("location_code"));
            assertEquals("TND", rs.getString("currency"));
            assertEquals("APPROVED", rs.getString("status"));
            assertEquals("legacy-user", rs.getString("created_by"));
        }
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select product_id, unit, ordered_quantity, received_quantity, "
                 + "status, unit_price_ht from purchase_order_lines where id = 'legacy-line'")) {
            assertTrue(rs.next());
            assertEquals("legacy-product", rs.getString("product_id"));
            assertEquals("CARTON", rs.getString("unit"));
            assertEquals(12.0, rs.getDouble("ordered_quantity"));
            assertEquals(4.0, rs.getDouble("received_quantity"));
            assertEquals("PARTIAL", rs.getString("status"));
            assertEquals(25.0, rs.getDouble("unit_price_ht"), 0.0001);
        }

        String createdAt = "2026-10-03T20:15:30.123456789Z";
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("insert into return_orders(id, status, direction, location_code, created_at, created_by) "
                + "values ('new-return', 'CONFIRMED', 'CUSTOMER_RETURN', 'STORE-1', '" + createdAt + "', 'agent')");
            stmt.executeUpdate("insert into return_order_lines(id, return_order_id, line_order, product_id, unit, quantity) "
                + "values ('new-return-line', 'new-return', 0, 'new-product', 'PIECE', 2)");
            new V23_OrderRepositoryTablesMigration().migrate(connection);
        }
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select r.created_at, r.status, l.product_id, l.quantity "
                 + "from return_orders r join return_order_lines l on l.return_order_id = r.id "
                 + "where r.id = 'new-return'")) {
            assertTrue(rs.next());
            assertEquals(createdAt, rs.getString("created_at"));
            assertEquals("CONFIRMED", rs.getString("status"));
            assertEquals("new-product", rs.getString("product_id"));
            assertEquals(2.0, rs.getDouble("quantity"));
            assertFalse(rs.next());
        }

        MigrationRunResult secondRun = runner(db).migrateIfNeeded();
        assertFalse(secondRun.migrationPerformed());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, secondRun.initialVersion());
    }

    @Test
    void v22BackfillsStockExitStateFromHistoricalInvoiceMovements() throws Exception {
        Path db = tempDir.resolve("v22-stock-exit.db");
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("create table invoices (id varchar(255), type varchar(32), numero_facture varchar(255))");
            stmt.executeUpdate("create table stock_movements (id varchar(255), type varchar(32), reference_id varchar(255))");
            stmt.executeUpdate("insert into invoices values ('inv-exited', 'VENTE', 'FAC-EXITED')");
            stmt.executeUpdate("insert into invoices values ('inv-open', 'VENTE', 'FAC-OPEN')");
            stmt.executeUpdate("insert into invoices values ('inv-purchase', 'ACHAT', 'FAC-PURCHASE')");
            stmt.executeUpdate("insert into stock_movements values ('mov-1', 'EXIT', 'inv-exited')");
            stmt.executeUpdate("insert into stock_movements values ('mov-2', 'EXIT', 'FAC-PURCHASE')");
        }

        try (Connection connection = dataSource(db).getConnection()) {
            new V22_InvoiceStockExitStateMigration().migrate(connection);
        }

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select id, stock_exit_processed from invoices order by id")) {
            assertTrue(rs.next());
            assertEquals("inv-exited", rs.getString("id"));
            assertEquals(1, rs.getInt("stock_exit_processed"));
            assertTrue(rs.next());
            assertEquals("inv-open", rs.getString("id"));
            assertEquals(0, rs.getInt("stock_exit_processed"));
            assertTrue(rs.next());
            assertEquals("inv-purchase", rs.getString("id"));
            assertEquals(0, rs.getInt("stock_exit_processed"));
        }
    }

    @Test
    void v23UpgradeAddsPaymentOperationTypeAndPreservesLedgerRows() throws Exception {
        Path db = tempDir.resolve("v23-payment-ledger.db");
        runner(db).migrateIfNeeded();

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("ALTER TABLE payment_ledger DROP COLUMN operation_type");
            stmt.executeUpdate("INSERT INTO payment_ledger(id, amount, created_at, external_ref, invoice_id, method, status) "
                    + "VALUES (501, 12.500000, '2026-10-01 10:00:00', 'REF-501', 'legacy-invoice', 'CASH', 'POSTED')");
            new DatabaseVersionService().markApplied(connection, 23);
        }

        MigrationRunResult upgrade = runner(db).migrateIfNeeded();

        assertEquals(23, upgrade.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, upgrade.finalVersion());
        assertEquals(versionsFrom(24), upgrade.appliedVersions());
        assertTrue(columnExists(db, "payment_ledger", "operation_type"));
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT amount, external_ref, invoice_id, method, status, operation_type "
                     + "FROM payment_ledger WHERE id = 501")) {
            assertTrue(rs.next());
            assertEquals(12.5, rs.getDouble("amount"));
            assertEquals("REF-501", rs.getString("external_ref"));
            assertEquals("legacy-invoice", rs.getString("invoice_id"));
            assertEquals("CASH", rs.getString("method"));
            assertEquals("POSTED", rs.getString("status"));
            assertNull(rs.getString("operation_type"));
        }
    }

    @Test
    void v24UpgradeAddsSessionRefundColumnsAndPreservesExistingRows() throws Exception {
        Path db = tempDir.resolve("v24-agent-session-refunds.db");
        runner(db).migrateIfNeeded();

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("ALTER TABLE agent_daily_sessions DROP COLUMN refund_count");
            stmt.executeUpdate("ALTER TABLE agent_daily_sessions DROP COLUMN total_refund_amount");
            stmt.executeUpdate("INSERT INTO agent_daily_sessions(id, agent_id, session_date, status, payment_count, "
                    + "return_count, sales_invoice_count, stock_transfer_count) "
                    + "VALUES ('legacy-session', 'agent-1', '2026-10-05', 'OPEN', 2, 1, 3, 0)");
            new DatabaseVersionService().markApplied(connection, 24);
        }

        MigrationRunResult upgrade = runner(db).migrateIfNeeded();
        assertEquals(24, upgrade.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, upgrade.finalVersion());
        assertEquals(versionsFrom(25), upgrade.appliedVersions());

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT agent_id, refund_count, total_refund_amount "
                     + "FROM agent_daily_sessions WHERE id = 'legacy-session'")) {
            assertTrue(rs.next());
            assertEquals("agent-1", rs.getString("agent_id"));
            assertEquals(0, rs.getInt("refund_count"));
            assertNull(rs.getString("total_refund_amount"));
        }
        MigrationRunResult secondRun = runner(db).migrateIfNeeded();
        assertFalse(secondRun.migrationPerformed());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, secondRun.finalVersion());
    }

    @Test
    void unversionedLegacyStockBalancesUpgradePreservesRows() throws Exception {
        Path db = tempDir.resolve("legacy-unversioned.db");
        createLegacyStockBalances(db, false);

        MigrationRunResult result = runner(db).migrateIfNeeded();

        assertEquals(0, result.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, result.finalVersion());
        assertLegacyRowUpgraded(db);
        assertTrue(indexExists(db, "idx_balances_product_location"));
        assertFalse(indexExists(db, "idx_balances_product_location_unit"));
    }

    @Test
    void versionedV2StockBalancesUpgradeAppliesOnlyV3AndIsIdempotent() throws Exception {
        Path db = tempDir.resolve("legacy-v2.db");
        createLegacyStockBalances(db, true);

        MigrationRunResult firstRun = runner(db).migrateIfNeeded();

        assertEquals(2, firstRun.initialVersion());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, firstRun.finalVersion());
        assertEquals(versionsFrom(3), firstRun.appliedVersions());
        assertLegacyRowUpgraded(db);
        assertTrue(columnExists(db, "products", "id"));
        assertTrue(columnExists(db, "stock_locations", "kind"));
        assertTrue(columnExists(db, "stock_locations", "description"));
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, currentVersion(db));

        MigrationRunResult secondRun = runner(db).migrateIfNeeded();

        assertFalse(secondRun.migrationPerformed());
        assertEquals(DatabaseVersionService.LATEST_SCHEMA_VERSION, secondRun.initialVersion());
    }

    @Test
    void v9PurchaseCurrencyMigrationBackfillsFromCompanySettings() throws Exception {
        Path db = tempDir.resolve("legacy-v8.db");
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("create table company_settings (currency varchar(255))");
            stmt.executeUpdate("insert into company_settings(currency) values ('EUR')");
            stmt.executeUpdate("create table purchase_orders (id varchar(36) not null, supplier_id varchar(36), "
                    + "location_code varchar(255), status varchar(255) not null, created_at timestamp not null, "
                    + "approved_at timestamp, closed_at timestamp, created_by varchar(255), primary key (id))");
            stmt.executeUpdate("insert into purchase_orders(id, supplier_id, status, created_at) "
                    + "values ('po-1', 'sup-1', 'DRAFT', datetime('now'))");
        }

        try (Connection connection = dataSource(db).getConnection()) {
            new V9_PurchaseCurrencyMigration().migrate(connection);
        }

        assertTrue(columnExists(db, "purchase_orders", "currency"));
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select currency from purchase_orders where id = 'po-1'")) {
            assertTrue(rs.next());
            assertEquals("EUR", rs.getString("currency"));
        }
    }

    @Test
    void v9PurchaseCurrencyMigrationFallsBackToTndWhenNoCompanySettings() throws Exception {
        Path db = tempDir.resolve("legacy-v8-no-company.db");
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("create table purchase_orders (id varchar(36) not null primary key, status varchar(255))");
            stmt.executeUpdate("insert into purchase_orders(id, status) values ('po-1', 'DRAFT')");
        }

        try (Connection connection = dataSource(db).getConnection()) {
            new V9_PurchaseCurrencyMigration().migrate(connection);
        }

        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select currency from purchase_orders where id = 'po-1'")) {
            assertTrue(rs.next());
            assertEquals("TND", rs.getString("currency"));
        }
    }

    @Test
    void v10SalesLineFinancialSnapshotBackfillsFromLegacyColumns() throws Exception {
        Path db = tempDir.resolve("legacy-v9-invoice.db");
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("create table invoice_lines ("
                    + "hors_stock boolean, line_index integer, prix_ttc_saisi boolean, "
                    + "prix_unitaire float, quantite float, remise_valeur float, sous_total float, "
                    + "taux_tva float, tva_applicable boolean, id integer primary key, "
                    + "invoice_id varchar(255) not null, remise_type varchar(255))");
            stmt.executeUpdate("insert into invoice_lines(id, invoice_id, prix_unitaire, quantite, sous_total, "
                    + "taux_tva, tva_applicable, prix_ttc_saisi) "
                    + "values (1, 'INV-1', 119.0, 2.0, 200.0, 0.19, 1, 1)");
            stmt.executeUpdate("insert into invoice_lines(id, invoice_id, prix_unitaire, quantite, sous_total, "
                    + "taux_tva, tva_applicable, prix_ttc_saisi) "
                    + "values (2, 'INV-1', 50.0, 1.0, 50.0, 0.0, 0, 0)");
        }

        try (Connection connection = dataSource(db).getConnection()) {
            new V10_SalesLineFinancialSnapshotMigration().migrate(connection);
        }

        assertTrue(columnExists(db, "invoice_lines", "prix_unit_ht"));
        assertTrue(columnExists(db, "invoice_lines", "gross_ht"));
        assertTrue(columnExists(db, "invoice_lines", "discount_amount"));
        assertTrue(columnExists(db, "invoice_lines", "net_ht"));
        assertTrue(columnExists(db, "invoice_lines", "vat_amount"));
        assertTrue(columnExists(db, "invoice_lines", "total_ttc"));
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select prix_unit_ht, gross_ht, discount_amount, net_ht, vat_amount, total_ttc "
                             + "from invoice_lines where id = 1")) {
            assertTrue(rs.next());
            assertEquals(100.0, rs.getDouble("prix_unit_ht"), 0.0001);
            assertEquals(200.0, rs.getDouble("gross_ht"), 0.0001);
            assertEquals(0.0, rs.getDouble("discount_amount"), 0.0001);
            assertEquals(200.0, rs.getDouble("net_ht"), 0.0001);
            assertEquals(38.0, rs.getDouble("vat_amount"), 0.0001);
            assertEquals(238.0, rs.getDouble("total_ttc"), 0.0001);
        }
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select vat_amount, total_ttc from invoice_lines where id = 2")) {
            assertTrue(rs.next());
            assertEquals(0.0, rs.getDouble("vat_amount"), 0.0001);
            assertEquals(50.0, rs.getDouble("total_ttc"), 0.0001);
        }
    }

    @Test
    void v10IsIdempotentAndNoOpWithoutInvoiceLinesTable() throws Exception {
        Path db = tempDir.resolve("v10-no-invoice.db");

        try (Connection connection = dataSource(db).getConnection()) {
            new V10_SalesLineFinancialSnapshotMigration().migrate(connection);
        }

        assertFalse(columnExists(db, "invoice_lines", "net_ht"));

        Path dbWithLines = tempDir.resolve("v10-idempotent.db");
        try (Connection connection = dataSource(dbWithLines).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("create table invoice_lines ("
                    + "prix_unitaire float, quantite float, sous_total float, taux_tva float, "
                    + "tva_applicable boolean, id integer primary key, invoice_id varchar(255) not null)");
            stmt.executeUpdate("insert into invoice_lines(id, invoice_id, prix_unitaire, quantite, sous_total, "
                    + "taux_tva, tva_applicable) values (1, 'INV-1', 10.0, 1.0, 10.0, 0.19, 1)");
        }
        try (Connection connection = dataSource(dbWithLines).getConnection()) {
            new V10_SalesLineFinancialSnapshotMigration().migrate(connection);
        }
        try (Connection connection = dataSource(dbWithLines).getConnection()) {
            new V10_SalesLineFinancialSnapshotMigration().migrate(connection);
        }
        try (Connection connection = dataSource(dbWithLines).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select prix_unit_ht, net_ht, total_ttc from invoice_lines where id = 1")) {
            assertTrue(rs.next());
            assertEquals(10.0, rs.getDouble("prix_unit_ht"), 0.0001);
            assertEquals(10.0, rs.getDouble("net_ht"), 0.0001);
            assertEquals(11.9, rs.getDouble("total_ttc"), 0.0001);
        }
    }

    @Test
    void v11AddsSourcePurchaseTraceabilityColumnAndIsIdempotent() throws Exception {
        Path db = tempDir.resolve("v11-source-purchase.db");
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            stmt.executeUpdate("create table invoice_lines ("
                    + "prix_unitaire float, quantite float, sous_total float, taux_tva float, "
                    + "tva_applicable boolean, id integer primary key, invoice_id varchar(255) not null)");
            stmt.executeUpdate("insert into invoice_lines(id, invoice_id, prix_unitaire, quantite, sous_total, "
                    + "taux_tva, tva_applicable) values (1, 'INV-1', 10.0, 1.0, 10.0, 0.19, 1)");
        }
        try (Connection connection = dataSource(db).getConnection()) {
            new V11_SourcePurchaseTraceabilityMigration().migrate(connection);
        }
        try (Connection connection = dataSource(db).getConnection()) {
            new V11_SourcePurchaseTraceabilityMigration().migrate(connection);
        }

        assertTrue(columnExists(db, "invoice_lines", "source_purchase_invoice_id"));
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select source_purchase_invoice_id from invoice_lines where id = 1")) {
            assertTrue(rs.next());
            assertNull(rs.getString("source_purchase_invoice_id"));
        }
    }

    @Test
    void v11IsNoOpWithoutInvoiceLinesTable() throws Exception {
        Path db = tempDir.resolve("v11-no-invoice.db");

        try (Connection connection = dataSource(db).getConnection()) {
            new V11_SourcePurchaseTraceabilityMigration().migrate(connection);
        }

        assertFalse(columnExists(db, "invoice_lines", "source_purchase_invoice_id"));
    }

    private MigrationRunner runner(Path db) {
        return new MigrationRunner(
                dataSource(db),
                new DatabaseVersionService(),
                migrationCatalog()
        );
    }

    static List<SQLiteSchemaMigration> migrationCatalog() {
        return List.of(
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
        );
    }

    static void seedVersion36(Path db) throws Exception {
        DatabaseVersionService versionService = new DatabaseVersionService();
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + db.toAbsolutePath())) {
            for (SQLiteSchemaMigration migration : migrationCatalog()) {
                if (migration.version() > 36) {
                    break;
                }
                boolean originalAutoCommit = connection.getAutoCommit();
                try {
                    connection.setAutoCommit(false);
                    migration.migrate(connection);
                    versionService.markApplied(connection, migration.version());
                    connection.commit();
                } catch (Exception e) {
                    connection.rollback();
                    throw e;
                } finally {
                    connection.setAutoCommit(originalAutoCommit);
                }
            }

            // schema.sql reflects the current schema. Remove post-V36 columns so this fixture
            // accurately represents a historical V36 database before later migrations run.
            if (SQLiteSchemaSupport.columnExists(connection, "categories", "icon")) {
                SQLiteSchemaSupport.execute(connection, "ALTER TABLE categories DROP COLUMN icon");
            }
            for (String column : List.of("cost_unit_amount_minor", "cost_total_amount_minor",
                    "cost_currency_code", "cost_currency_scale", "cost_price_basis",
                    "cost_scale_policy_version")) {
                if (SQLiteSchemaSupport.columnExists(connection, "invoice_lines", column)) {
                    SQLiteSchemaSupport.execute(connection, "ALTER TABLE invoice_lines DROP COLUMN " + column);
                }
            }
        }
    }

    private static List<Integer> versionsFrom(int firstVersion) {
        return IntStream.rangeClosed(firstVersion, DatabaseVersionService.LATEST_SCHEMA_VERSION)
                .boxed()
                .toList();
    }

    private DataSource dataSource(Path db) {
        DriverManagerDataSource dataSource = new DriverManagerDataSource();
        dataSource.setDriverClassName("org.sqlite.JDBC");
        dataSource.setUrl("jdbc:sqlite:" + db.toAbsolutePath());
        return dataSource;
    }

    private void createLegacyStockBalances(Path db, boolean versionedV2) throws Exception {
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement()) {
            if (versionedV2) {
                stmt.executeUpdate("create table database_version (version integer not null, updated_at timestamp not null)");
                stmt.executeUpdate("insert into database_version(version, updated_at) values (2, datetime('now'))");
            }
            stmt.executeUpdate("create table stock_balances ("
                    + "current_quantity float not null, "
                    + "created_at timestamp not null, "
                    + "id integer primary key, "
                    + "last_movement_timestamp timestamp, "
                    + "updated_at timestamp not null, "
                    + "product_id varchar(255) not null, "
                    + "location_id varchar(255) not null, "
                    + "reserved_quantity float)");
            stmt.executeUpdate("create unique index idx_balances_product_location "
                    + "on stock_balances(product_id, location_id)");
            stmt.executeUpdate("create table stock_locations ("
                    + "active boolean, "
                    + "display_order integer, "
                    + "created_at timestamp, "
                    + "updated_at timestamp, "
                    + "code varchar(255) not null, "
                    + "id varchar(255) not null, "
                    + "label varchar(255), "
                    + "parent_id varchar(255), "
                    + "type varchar(255), "
                    + "warehouse_id varchar(255), "
                    + "primary key (id))");
            stmt.executeUpdate("insert into stock_locations("
                    + "id, code, label, type, active, created_at, updated_at) values ("
                    + "'LOC-1', 'LOC-1', 'Legacy Location', 'STORE', 1, "
                    + "'2026-01-01 10:00:00', '2026-01-02 11:00:00')");
            stmt.executeUpdate("insert into stock_balances("
                    + "id, product_id, location_id, current_quantity, reserved_quantity, "
                    + "created_at, updated_at, last_movement_timestamp) values ("
                    + "1, 'PROD-1', 'LOC-1', 7.5, 2.0, "
                    + "'2026-01-01 10:00:00', '2026-01-02 11:00:00', '2026-01-03 12:00:00')");
        }
    }

    private void assertLegacyRowUpgraded(Path db) throws Exception {
        assertTrue(columnExists(db, "stock_balances", "base_unit"));
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select product_id, location_id, base_unit, "
                     + "current_quantity, reserved_quantity from stock_balances where id = 1")) {
            assertTrue(rs.next());
            assertEquals("PROD-1", rs.getString("product_id"));
            assertEquals("LOC-1", rs.getString("location_id"));
            assertEquals("piece", rs.getString("base_unit"));
            assertEquals(7.5, rs.getDouble("current_quantity"), 0.001);
            assertEquals(2.0, rs.getDouble("reserved_quantity"), 0.001);
        }
    }

    private boolean columnExists(Path db, String tableName, String columnName) throws Exception {
        try (Connection connection = dataSource(db).getConnection()) {
            return SQLiteSchemaSupport.columnExists(connection, tableName, columnName);
        }
    }

    private boolean tableExists(Path db, String tableName) throws Exception {
        try (Connection connection = dataSource(db).getConnection()) {
            return SQLiteSchemaSupport.tableExists(connection, tableName);
        }
    }

    private boolean indexExists(Path db, String indexName) throws Exception {
        try (Connection connection = dataSource(db).getConnection()) {
            return SQLiteSchemaSupport.indexExists(connection, indexName);
        }
    }

    private boolean triggerExists(Path db, String triggerName) throws Exception {
        try (Connection connection = dataSource(db).getConnection();
             var statement = connection.prepareStatement(
                     "select 1 from sqlite_master where type = 'trigger' and name = ?")) {
            statement.setString(1, triggerName);
            try (ResultSet result = statement.executeQuery()) {
                return result.next();
            }
        }
    }

    private String returnId(Path db, long id) throws Exception {
        try (Connection connection = dataSource(db).getConnection();
             Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select return_id from invoice_returns where id = " + id)) {
            assertTrue(rs.next());
            return rs.getString(1);
        }
    }

    private int currentVersion(Path db) throws Exception {
        try (Connection connection = dataSource(db).getConnection()) {
            return new DatabaseVersionService().currentVersion(connection);
        }
    }
}
