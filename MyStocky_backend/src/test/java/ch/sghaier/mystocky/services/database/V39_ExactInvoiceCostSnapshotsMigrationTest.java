package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class V39_ExactInvoiceCostSnapshotsMigrationTest {
    @Test
    void addsExactSnapshotColumnsWithoutBackfillAndEnforcesCompleteIntegerMetadata(@TempDir Path directory)
            throws Exception {
        Path database = directory.resolve("invoice-cost-v39.sqlite");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            SQLiteSchemaSupport.execute(connection,
                    "CREATE TABLE invoice_lines (id INTEGER PRIMARY KEY, cout_unitaire_ht DECIMAL(19,4), "
                            + "cout_total_ht DECIMAL(19,4))");
            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO invoice_lines(id, cout_unitaire_ht, cout_total_ht) VALUES (1, 10.001, NULL), (2, 0, 0)");
            String legacyValue = scalar(connection,
                    "SELECT CAST(cout_unitaire_ht AS TEXT) FROM invoice_lines WHERE id=1");
            String legacyType = scalar(connection,
                    "SELECT typeof(cout_unitaire_ht) FROM invoice_lines WHERE id=1");

            V39_ExactInvoiceCostSnapshotsMigration migration = new V39_ExactInvoiceCostSnapshotsMigration();
            migration.migrate(connection);
            migration.migrate(connection);

            assertEquals(legacyValue, scalar(connection,
                    "SELECT CAST(cout_unitaire_ht AS TEXT) FROM invoice_lines WHERE id=1"));
            assertEquals(legacyType, scalar(connection,
                    "SELECT typeof(cout_unitaire_ht) FROM invoice_lines WHERE id=1"));
            assertNull(scalarObject(connection,
                    "SELECT cost_unit_amount_minor FROM invoice_lines WHERE id=1"));
            assertNull(scalarObject(connection,
                    "SELECT cost_currency_code FROM invoice_lines WHERE id=2"));

            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO invoice_lines(id, cost_unit_amount_minor, cost_total_amount_minor, "
                            + "cost_currency_code, cost_currency_scale, cost_price_basis, cost_scale_policy_version) "
                            + "VALUES (3, 10001, 30003, 'TND', 3, 'HT', 'money-scale-v1')");
            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO invoice_lines(id, cost_unit_amount_minor, cost_total_amount_minor, "
                            + "cost_currency_code, cost_currency_scale, cost_price_basis, cost_scale_policy_version) "
                            + "VALUES (4, 0, 0, 'TND', 3, 'HT', 'money-scale-v1')");
            assertEquals("integer", scalar(connection,
                    "SELECT typeof(cost_unit_amount_minor) FROM invoice_lines WHERE id=3"));
            assertEquals("0", scalar(connection,
                    "SELECT CAST(cost_unit_amount_minor AS TEXT) FROM invoice_lines WHERE id=4"));

            assertThrows(SQLException.class, () -> SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO invoice_lines(id, cost_unit_amount_minor, cost_total_amount_minor, "
                            + "cost_currency_code, cost_currency_scale, cost_price_basis, cost_scale_policy_version) "
                            + "VALUES (5, 10.5, 21, 'TND', 3, 'HT', 'money-scale-v1')"));
            assertThrows(SQLException.class, () -> SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO invoice_lines(id, cost_unit_amount_minor, cost_total_amount_minor, "
                            + "cost_currency_code, cost_currency_scale, cost_price_basis, cost_scale_policy_version) "
                            + "VALUES (6, 100, 200, 'EUR', 3, 'HT', 'money-scale-v1')"));
            assertThrows(SQLException.class, () -> SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO invoice_lines(id, cost_unit_amount_minor, cost_currency_code, "
                            + "cost_currency_scale, cost_price_basis, cost_scale_policy_version) "
                            + "VALUES (7, 100, 'TND', 3, 'HT', 'money-scale-v1')"));
        }
    }

    @Test
    void createsCanonicalUniqueIndexesAndFailsWithoutDeletingDuplicateRows(@TempDir Path directory)
            throws Exception {
        Path database = directory.resolve("unique-indexes-v39.sqlite");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            SQLiteSchemaSupport.execute(connection, "CREATE TABLE product_units (product_id TEXT, unit_name TEXT)");
            SQLiteSchemaSupport.execute(connection, "CREATE TABLE products (sku TEXT)");
            SQLiteSchemaSupport.execute(connection, "CREATE TABLE stock_locations (code TEXT)");
            SQLiteSchemaSupport.execute(connection,
                    "CREATE TABLE unit_conversion_rules (product_id TEXT, from_unit TEXT, to_unit TEXT)");
            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO product_units VALUES ('p1', 'box'), ('p1', 'piece')");
            SQLiteSchemaSupport.execute(connection, "INSERT INTO products VALUES ('SKU-1'), (NULL)");
            SQLiteSchemaSupport.execute(connection, "INSERT INTO stock_locations VALUES ('MAIN')");
            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO unit_conversion_rules VALUES ('p1', 'box', 'piece')");

            V39_ExactInvoiceCostSnapshotsMigration migration = new V39_ExactInvoiceCostSnapshotsMigration();
            migration.migrate(connection);
            assertEquals(1, uniqueIndexCount(connection, "product_units", "idx_product_units_unique"));
            assertEquals(1, uniqueIndexCount(connection, "products", "idx_products_sku_unique"));
            assertEquals(1, uniqueIndexCount(connection, "stock_locations", "idx_stock_locations_code"));
            assertEquals(1, uniqueIndexCount(connection, "unit_conversion_rules", "idx_unit_conversion_rules_unique"));
        }

        Path duplicateDatabase = directory.resolve("duplicate-products-v39.sqlite");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + duplicateDatabase.toAbsolutePath())) {
            SQLiteSchemaSupport.execute(connection, "CREATE TABLE product_units (product_id TEXT, unit_name TEXT)");
            SQLiteSchemaSupport.execute(connection, "CREATE TABLE products (sku TEXT)");
            SQLiteSchemaSupport.execute(connection, "INSERT INTO product_units VALUES ('p1', 'box')");
            SQLiteSchemaSupport.execute(connection, "INSERT INTO products VALUES ('DUPLICATE'), ('DUPLICATE')");
            connection.setAutoCommit(false);

            assertThrows(SQLException.class,
                    () -> new V39_ExactInvoiceCostSnapshotsMigration().migrate(connection));
            connection.rollback();
            assertEquals(2, scalarLong(connection, "SELECT COUNT(*) FROM products WHERE sku='DUPLICATE'"));
            assertEquals(0, uniqueIndexCount(connection, "product_units", "idx_product_units_unique"));
        }
    }

    @Test
    void normalizesRefundCountMetadataAndColumnOrderWithoutLosingRows(@TempDir Path directory) throws Exception {
        Path database = directory.resolve("refund-count-v39.sqlite");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            createAgentDailySessionsWithLegacyRefundColumn(connection);
            SQLiteSchemaSupport.execute(connection, "INSERT INTO agent_daily_sessions "
                    + "(id, agent_id, payment_count, return_count, sales_invoice_count, session_date, "
                    + "stock_transfer_count, status, refund_count, total_refund_amount) "
                    + "VALUES ('session-1', 'agent-1', 4, 1, 3, '2026-12-15', 2, 'CLOSED', 2, 12.5)");

            new V39_ExactInvoiceCostSnapshotsMigration().migrate(connection);

            assertEquals(List.of(
                    "auto_closed", "cash_difference", "declared_cash", "opening_cash", "payment_count",
                    "return_count", "sales_invoice_count", "session_date", "stock_transfer_count",
                    "total_return_amount", "total_revenue", "total_sales_amount", "closed_at", "created_at",
                    "expected_close_at", "expected_open_at", "first_activity_at", "last_activity_at", "opened_at",
                    "prepared_at", "updated_at", "agent_id", "agent_name", "close_note", "id",
                    "linked_cash_session_id", "presence_status", "site_id", "status", "refund_count",
                    "total_refund_amount"), columnNames(connection, "agent_daily_sessions"));
            assertEquals(1, refundCountNotNull(connection));
            assertEquals("0", refundCountDefault(connection));
            assertEquals(1, scalarLong(connection, "SELECT COUNT(*) FROM agent_daily_sessions WHERE id='session-1'"));
            assertEquals(2, scalarLong(connection,
                    "SELECT refund_count FROM agent_daily_sessions WHERE id='session-1'"));
            assertEquals("12.5", scalar(connection,
                    "SELECT CAST(total_refund_amount AS TEXT) FROM agent_daily_sessions WHERE id='session-1'"));
        }
    }

    @Test
    void rejectsRefundCountNullsInsteadOfChangingStoredValues(@TempDir Path directory) throws Exception {
        Path database = directory.resolve("refund-count-null-v39.sqlite");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            createAgentDailySessionsWithLegacyRefundColumn(connection);
            SQLiteSchemaSupport.execute(connection, "INSERT INTO agent_daily_sessions "
                    + "(id, agent_id, payment_count, return_count, sales_invoice_count, session_date, "
                    + "stock_transfer_count, status, refund_count) "
                    + "VALUES ('session-null', 'agent-1', 0, 0, 0, '2026-12-15', 0, 'CLOSED', NULL)");

            SQLException failure = assertThrows(SQLException.class,
                    () -> new V39_ExactInvoiceCostSnapshotsMigration().migrate(connection));
            org.junit.jupiter.api.Assertions.assertTrue(failure.getMessage().contains("NULL values require review"));
            assertEquals(1, scalarLong(connection, "SELECT COUNT(*) FROM agent_daily_sessions "
                    + "WHERE id='session-null' AND refund_count IS NULL"));
        }
    }

    private void createAgentDailySessionsWithLegacyRefundColumn(Connection connection) throws SQLException {
        SQLiteSchemaSupport.execute(connection, "CREATE TABLE agent_daily_sessions ("
                + "auto_closed boolean, cash_difference float, declared_cash float, opening_cash float, "
                + "payment_count integer not null, refund_count INTEGER, return_count integer not null, "
                + "sales_invoice_count integer not null, session_date date not null, "
                + "stock_transfer_count integer not null, total_return_amount float, total_revenue float, "
                + "total_sales_amount float, closed_at timestamp, created_at timestamp, "
                + "expected_close_at timestamp, expected_open_at timestamp, first_activity_at timestamp, "
                + "last_activity_at timestamp, opened_at timestamp, prepared_at timestamp, updated_at timestamp, "
                + "agent_id varchar(255) not null, agent_name varchar(255), close_note varchar(255), "
                + "id varchar(255) not null, linked_cash_session_id varchar(255), presence_status varchar(255), "
                + "site_id varchar(255), status varchar(255) not null "
                + "check (status in ('PREPARED','OPEN','CLOSED','ABSENT')), total_refund_amount float, "
                + "primary key (id))");
    }

    private int uniqueIndexCount(Connection connection, String table, String indexName) throws SQLException {
        int count = 0;
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("PRAGMA index_list(" + table + ")")) {
            while (result.next()) {
                if (indexName.equals(result.getString("name")) && result.getInt("unique") == 1) count++;
            }
        }
        return count;
    }

    private List<String> columnNames(Connection connection, String table) throws SQLException {
        List<String> names = new ArrayList<>();
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("PRAGMA table_info(" + table + ")")) {
            while (result.next()) names.add(result.getString("name"));
        }
        return names;
    }

    private int refundCountNotNull(Connection connection) throws SQLException {
        return columnProperty(connection, "notnull");
    }

    private String refundCountDefault(Connection connection) throws SQLException {
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("PRAGMA table_info(agent_daily_sessions)")) {
            while (result.next()) {
                if ("refund_count".equals(result.getString("name"))) return result.getString("dflt_value");
            }
        }
        return null;
    }

    private int columnProperty(Connection connection, String property) throws SQLException {
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("PRAGMA table_info(agent_daily_sessions)")) {
            while (result.next()) {
                if ("refund_count".equals(result.getString("name"))) return result.getInt(property);
            }
        }
        throw new AssertionError("agent_daily_sessions.refund_count is missing");
    }

    private long scalarLong(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement(); var result = statement.executeQuery(sql)) {
            if (!result.next()) throw new AssertionError("Query returned no row: " + sql);
            return result.getLong(1);
        }
    }

    private String scalar(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement(); var result = statement.executeQuery(sql)) {
            if (!result.next()) throw new AssertionError("Query returned no row: " + sql);
            return result.getString(1);
        }
    }

    private Object scalarObject(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement(); var result = statement.executeQuery(sql)) {
            if (!result.next()) throw new AssertionError("Query returned no row: " + sql);
            return result.getObject(1);
        }
    }
}
