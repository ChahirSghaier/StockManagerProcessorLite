package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

/** Adds exact Money v2 cost snapshots without rewriting legacy invoice-line values. */
@Component
public class V39_ExactInvoiceCostSnapshotsMigration implements SQLiteSchemaMigration {
    private static final String CURRENCY_SCALE = "CASE NEW.cost_currency_code "
            + "WHEN 'TND' THEN 3 WHEN 'EUR' THEN 2 WHEN 'USD' THEN 2 WHEN 'GBP' THEN 2 "
            + "WHEN 'CHF' THEN 2 WHEN 'CAD' THEN 2 WHEN 'MAD' THEN 2 WHEN 'DZD' THEN 2 "
            + "WHEN 'LYD' THEN 3 WHEN 'KWD' THEN 3 WHEN 'EGP' THEN 2 WHEN 'SAR' THEN 2 "
            + "WHEN 'AED' THEN 2 WHEN 'QAR' THEN 2 WHEN 'XOF' THEN 0 WHEN 'XAF' THEN 0 "
            + "WHEN 'NGN' THEN 2 WHEN 'ZAR' THEN 2 WHEN 'MRU' THEN 2 ELSE -1 END";

    @Override
    public int version() {
        return 39;
    }

    @Override
    public String description() {
        return "Normalize the V39 schema and add exact Money v2 invoice cost snapshots";
    }

    @Override
    public void migrate(Connection connection) throws SQLException {
        if (SQLiteSchemaSupport.tableExists(connection, "invoice_lines")) {
            addColumn(connection, "cost_unit_amount_minor",
                    "INTEGER CHECK (cost_unit_amount_minor IS NULL OR "
                            + "(typeof(cost_unit_amount_minor) = 'integer' AND cost_unit_amount_minor >= 0))");
            addColumn(connection, "cost_total_amount_minor",
                    "INTEGER CHECK (cost_total_amount_minor IS NULL OR "
                            + "(typeof(cost_total_amount_minor) = 'integer' AND cost_total_amount_minor >= 0))");
            addColumn(connection, "cost_currency_code",
                    "TEXT CHECK (cost_currency_code IS NULL OR length(trim(cost_currency_code)) = 3)");
            addColumn(connection, "cost_currency_scale",
                    "INTEGER CHECK (cost_currency_scale IS NULL OR cost_currency_scale BETWEEN 0 AND 6)");
            addColumn(connection, "cost_price_basis",
                    "TEXT CHECK (cost_price_basis IS NULL OR cost_price_basis = 'HT')");
            addColumn(connection, "cost_scale_policy_version",
                    "TEXT CHECK (cost_scale_policy_version IS NULL OR "
                            + "cost_scale_policy_version = 'money-scale-v1')");

            createSnapshotTrigger(connection, "invoice_cost_snapshot_insert_guard", "INSERT");
            createSnapshotTrigger(connection, "invoice_cost_snapshot_update_guard",
                    "UPDATE OF cost_unit_amount_minor, cost_total_amount_minor, cost_currency_code, "
                            + "cost_currency_scale, cost_price_basis, cost_scale_policy_version");
        }

        createUniqueIndexIfTableExists(connection, "product_units", "idx_product_units_unique",
                "product_id, unit_name");
        createUniqueIndexIfTableExists(connection, "products", "idx_products_sku_unique", "sku");
        createUniqueIndexIfTableExists(connection, "stock_locations", "idx_stock_locations_code", "code");
        createUniqueIndexIfTableExists(connection, "unit_conversion_rules", "idx_unit_conversion_rules_unique",
                "product_id, from_unit, to_unit");

        normalizeStockBalanceUnitColumns(connection);
        normalizeAgentDailySessionRefundCount(connection);
    }

    private void createUniqueIndexIfTableExists(
            Connection connection,
            String table,
            String index,
            String columns
    ) throws SQLException {
        if (SQLiteSchemaSupport.tableExists(connection, table)) {
            SQLiteSchemaSupport.execute(connection,
                    "CREATE UNIQUE INDEX IF NOT EXISTS " + index + " ON " + table + "(" + columns + ")");
        }
    }

    private void normalizeStockBalanceUnitColumns(Connection connection) throws SQLException {
        if (!SQLiteSchemaSupport.tableExists(connection, "stock_balances")
                || !SQLiteSchemaSupport.columnExists(connection, "stock_balances", "commercial_unit")) return;
        if (!SQLiteSchemaSupport.columnExists(connection, "stock_balances", "base_unit")) {
            throw new SQLException("Cannot normalize stock_balances: base_unit is missing");
        }

        long conflictingValues = count(connection, "SELECT COUNT(*) FROM stock_balances "
                + "WHERE commercial_unit IS NOT NULL AND trim(commercial_unit) <> '' "
                + "AND base_unit IS NOT NULL AND trim(base_unit) <> '' "
                + "AND lower(trim(commercial_unit)) <> lower(trim(base_unit))");
        if (conflictingValues > 0) {
            throw new SQLException("Cannot normalize stock_balances: commercial_unit conflicts with base_unit "
                    + "on " + conflictingValues + " row(s)");
        }
        SQLiteSchemaSupport.execute(connection, "UPDATE stock_balances SET base_unit = commercial_unit "
                + "WHERE (base_unit IS NULL OR trim(base_unit) = '') "
                + "AND commercial_unit IS NOT NULL AND trim(commercial_unit) <> ''");
        SQLiteSchemaSupport.dropColumnIfExists(connection, "stock_balances", "commercial_unit");
    }

    private void normalizeAgentDailySessionRefundCount(Connection connection) throws SQLException {
        if (!SQLiteSchemaSupport.tableExists(connection, "agent_daily_sessions")) return;

        List<String> expectedColumns = List.of(
                "auto_closed", "cash_difference", "declared_cash", "opening_cash", "payment_count",
                "return_count", "sales_invoice_count", "session_date", "stock_transfer_count",
                "total_return_amount", "total_revenue", "total_sales_amount", "closed_at", "created_at",
                "expected_close_at", "expected_open_at", "first_activity_at", "last_activity_at", "opened_at",
                "prepared_at", "updated_at", "agent_id", "agent_name", "close_note", "id",
                "linked_cash_session_id", "presence_status", "site_id", "status", "refund_count",
                "total_refund_amount");
        boolean notNull = false;
        String defaultValue = null;
        List<String> actualColumns = new ArrayList<>();
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("PRAGMA table_info(agent_daily_sessions)")) {
            while (result.next()) {
                String name = result.getString("name");
                actualColumns.add(name);
                if ("refund_count".equalsIgnoreCase(name)) {
                    notNull = result.getInt("notnull") == 1;
                    defaultValue = result.getString("dflt_value");
                }
            }
        }

        if (!actualColumns.contains("refund_count")) return;
        if (expectedColumns.equals(actualColumns) && notNull && "0".equals(defaultValue)) return;
        if (expectedColumns.size() != actualColumns.size() || !expectedColumns.containsAll(actualColumns)) {
            throw new SQLException("Cannot normalize agent_daily_sessions.refund_count because the table columns "
                    + "do not match the supported V39 migration shape");
        }

        if (count(connection, "SELECT COUNT(*) FROM agent_daily_sessions WHERE refund_count IS NULL") > 0) {
            throw new SQLException("Cannot normalize agent_daily_sessions.refund_count: NULL values require review");
        }

        List<String> dependentObjects = new ArrayList<>();
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("SELECT type || ':' || name FROM sqlite_master "
                     + "WHERE tbl_name='agent_daily_sessions' AND type IN ('index','trigger') "
                     + "AND sql IS NOT NULL ORDER BY type, name")) {
            while (result.next()) dependentObjects.add(result.getString(1));
        }
        if (!dependentObjects.isEmpty()) {
            throw new SQLException("Cannot normalize agent_daily_sessions.refund_count with dependent objects: "
                    + dependentObjects);
        }
        if (hasInboundForeignKey(connection, "agent_daily_sessions")) {
            throw new SQLException("Cannot normalize agent_daily_sessions.refund_count while another table "
                    + "references agent_daily_sessions");
        }

        String oldTable = "agent_daily_sessions_v39_old";
        SQLiteSchemaSupport.execute(connection, "ALTER TABLE agent_daily_sessions RENAME TO " + oldTable);
        SQLiteSchemaSupport.execute(connection, "CREATE TABLE agent_daily_sessions ("
                + "auto_closed boolean, cash_difference float, declared_cash float, opening_cash float, "
                + "payment_count integer not null, return_count integer not null, "
                + "sales_invoice_count integer not null, session_date date not null, "
                + "stock_transfer_count integer not null, total_return_amount float, total_revenue float, "
                + "total_sales_amount float, closed_at timestamp, created_at timestamp, "
                + "expected_close_at timestamp, expected_open_at timestamp, first_activity_at timestamp, "
                + "last_activity_at timestamp, opened_at timestamp, prepared_at timestamp, updated_at timestamp, "
                + "agent_id varchar(255) not null, agent_name varchar(255), close_note varchar(255), "
                + "id varchar(255) not null, linked_cash_session_id varchar(255), presence_status varchar(255), "
                + "site_id varchar(255), status varchar(255) not null "
                + "check (status in ('PREPARED','OPEN','CLOSED','ABSENT')), "
                + "refund_count integer not null default 0, total_refund_amount float, primary key (id))");

        String columns = String.join(", ", expectedColumns);
        SQLiteSchemaSupport.execute(connection, "INSERT INTO agent_daily_sessions (" + columns + ") "
                + "SELECT " + columns + " FROM " + oldTable);
        SQLiteSchemaSupport.execute(connection, "DROP TABLE " + oldTable);
    }

    private boolean hasInboundForeignKey(Connection connection, String referencedTable) throws SQLException {
        List<String> tables = new ArrayList<>();
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("SELECT name FROM sqlite_master "
                     + "WHERE type='table' AND name NOT LIKE 'sqlite_%'")) {
            while (result.next()) tables.add(result.getString(1));
        }
        for (String table : tables) {
            if (table.equalsIgnoreCase(referencedTable)) continue;
            try (var statement = connection.createStatement();
                 var result = statement.executeQuery("PRAGMA foreign_key_list(\"" + table.replace("\"", "\"\"")
                         + "\")")) {
                while (result.next()) {
                    if (referencedTable.equalsIgnoreCase(result.getString("table"))) return true;
                }
            }
        }
        return false;
    }

    private long count(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement(); var result = statement.executeQuery(sql)) {
            return result.next() ? result.getLong(1) : 0;
        }
    }

    private void addColumn(Connection connection, String name, String definition) throws SQLException {
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", name)) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE invoice_lines ADD COLUMN " + name + " " + definition);
        }
    }

    private void createSnapshotTrigger(Connection connection, String name, String event) throws SQLException {
        String noSnapshot = "NEW.cost_unit_amount_minor IS NULL AND NEW.cost_total_amount_minor IS NULL "
                + "AND NEW.cost_currency_code IS NULL AND NEW.cost_currency_scale IS NULL "
                + "AND NEW.cost_price_basis IS NULL AND NEW.cost_scale_policy_version IS NULL";
        String completeSnapshot = "NEW.cost_unit_amount_minor IS NOT NULL AND NEW.cost_total_amount_minor IS NOT NULL "
                + "AND typeof(NEW.cost_unit_amount_minor) = 'integer' "
                + "AND typeof(NEW.cost_total_amount_minor) = 'integer' "
                + "AND NEW.cost_unit_amount_minor >= 0 AND NEW.cost_total_amount_minor >= 0 "
                + "AND NEW.cost_currency_code IS NOT NULL AND NEW.cost_currency_scale IS NOT NULL "
                + "AND NEW.cost_currency_scale = (" + CURRENCY_SCALE + ") "
                + "AND NEW.cost_price_basis = 'HT' "
                + "AND NEW.cost_scale_policy_version = 'money-scale-v1'";
        SQLiteSchemaSupport.execute(connection,
                "CREATE TRIGGER IF NOT EXISTS " + name + " BEFORE " + event + " ON invoice_lines "
                        + "WHEN NOT ((" + noSnapshot + ") OR (" + completeSnapshot + ")) "
                        + "BEGIN SELECT RAISE(ABORT, 'invalid exact invoice cost snapshot'); END");
    }
}
