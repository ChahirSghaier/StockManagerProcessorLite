package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Component("sqliteSchemaMigrationInitializer")
public class MigrationRunner implements InitializingBean {

    private static final Logger logger = LoggerFactory.getLogger(MigrationRunner.class);

    private final DataSource dataSource;
    private final DatabaseVersionService versionService;
    private final List<SQLiteSchemaMigration> migrations;

    public MigrationRunner(
            DataSource dataSource,
            DatabaseVersionService versionService,
            List<SQLiteSchemaMigration> migrations
    ) {
        this.dataSource = dataSource;
        this.versionService = versionService;
        this.migrations = migrations.stream()
                .sorted(Comparator.comparingInt(SQLiteSchemaMigration::version))
                .toList();
        validateMigrationSet();
    }

    @Override
    public void afterPropertiesSet() {
        migrateIfNeeded();
    }

    public MigrationRunResult migrateIfNeeded() {
        try (Connection connection = dataSource.getConnection()) {
            if (!isSQLite(connection)) {
                logger.debug("SQLite schema migrations skipped for non-SQLite datasource");
                return new MigrationRunResult(false, 0, 0, List.of());
            }

            configureConnection(connection);
            int initialVersion = versionService.currentVersion(connection);
            if (initialVersion > DatabaseVersionService.LATEST_SCHEMA_VERSION) {
                throw new IllegalStateException("SQLite database schema version " + initialVersion
                        + " is newer than this application supports ("
                        + DatabaseVersionService.LATEST_SCHEMA_VERSION + ")");
            }

            int currentVersion = initialVersion;
            List<Integer> appliedVersions = new ArrayList<>();
            for (SQLiteSchemaMigration migration : migrations) {
                if (migration.version() > currentVersion) {
                    applyMigration(connection, migration);
                    currentVersion = migration.version();
                    appliedVersions.add(migration.version());
                }
            }

            validateLatestSchema(connection);
            if (appliedVersions.isEmpty()) {
                logger.info("SQLite schema is current at version {}", currentVersion);
            } else {
                logger.info("SQLite schema migrated from version {} to {} using migrations {}",
                        initialVersion, currentVersion, appliedVersions);
            }
            return new MigrationRunResult(true, initialVersion, currentVersion, List.copyOf(appliedVersions));
        } catch (Exception e) {
            throw new IllegalStateException("SQLite schema migration failed", e);
        }
    }

    private void applyMigration(Connection connection, SQLiteSchemaMigration migration) throws Exception {
        boolean originalAutoCommit = connection.getAutoCommit();
        try {
            connection.setAutoCommit(false);
            logger.info("Applying SQLite schema migration V{}: {}", migration.version(), migration.description());
            migration.migrate(connection);
            versionService.markApplied(connection, migration.version());
            connection.commit();
        } catch (Exception e) {
            rollbackQuietly(connection);
            throw e;
        } finally {
            connection.setAutoCommit(originalAutoCommit);
        }
    }

    private void validateMigrationSet() {
        Set<Integer> versions = migrations.stream()
                .map(SQLiteSchemaMigration::version)
                .collect(Collectors.toSet());
        if (versions.size() != migrations.size()) {
            throw new IllegalStateException("Duplicate SQLite schema migration version detected");
        }
        int latest = migrations.stream()
                .mapToInt(SQLiteSchemaMigration::version)
                .max()
                .orElse(0);
        if (latest != DatabaseVersionService.LATEST_SCHEMA_VERSION) {
            throw new IllegalStateException("Latest SQLite migration is V" + latest
                    + " but expected V" + DatabaseVersionService.LATEST_SCHEMA_VERSION);
        }
    }

    private void validateLatestSchema(Connection connection) throws SQLException {
        requireTable(connection, "database_version");
        requireTable(connection, "products");
        requireTable(connection, "product_units");
        requireTable(connection, "categories");
        requireTable(connection, "stock_balances");
        requireTable(connection, "stock_locations");
        requireUniqueIndex(connection, "stock_locations", "idx_stock_locations_code");
        requireTable(connection, "stock_movements");
        requireTable(connection, "procurement_suppliers");
        requireColumn(connection, "procurement_suppliers", "matricule_fiscal");
        requireColumn(connection, "procurement_suppliers", "contact_email");
        requireColumn(connection, "procurement_suppliers", "phone");
        requireTable(connection, "purchase_orders");
        requireColumn(connection, "purchase_orders", "currency");
        requireTable(connection, "purchase_order_lines");
        requireColumn(connection, "purchase_order_lines", "ordered_quantity");
        requireColumn(connection, "purchase_order_lines", "received_quantity");
        requireColumn(connection, "purchase_order_lines", "unit_price_ht");
        requireColumn(connection, "purchase_order_lines", "total_ttc");
        requireTable(connection, "invoice_returns");
        requireTable(connection, "invoice_financial_corrections");
        requireColumn(connection, "invoice_financial_corrections", "invoice_id");
        requireColumn(connection, "invoice_financial_corrections", "amount_before");
        requireColumn(connection, "invoice_financial_corrections", "amount_after");
        requireColumn(connection, "invoice_financial_corrections", "paid_amount_at_correction");
        requireColumn(connection, "invoice_financial_corrections", "actor_id");
        requireColumn(connection, "invoice_financial_corrections", "reason");
        requireIndex(connection, "idx_invoice_financial_corrections_invoice_created");
        requireTable(connection, "setup_state");
        requireTable(connection, "product_unit_thresholds");
        requireTable(connection, "return_orders");
        requireTable(connection, "return_order_lines");
        requireTable(connection, "sales_orders");
        requireTable(connection, "sales_order_lines");
        requireTable(connection, "transfer_orders");
        requireTable(connection, "transfer_order_lines");
        requireTable(connection, "immediate_stock_transfer_operations");
        requireTable(connection, "stock_initialization_operations");
        requireTable(connection, "unit_conversion_rules");
        requireUniqueIndex(connection, "product_units", "idx_product_units_unique");
        requireUniqueIndex(connection, "products", "idx_products_sku_unique");
        requireUniqueIndex(connection, "unit_conversion_rules", "idx_unit_conversion_rules_unique");
        requireColumn(connection, "stock_balances", "product_id");
        requireColumn(connection, "stock_balances", "location_id");
        requireColumn(connection, "stock_balances", "base_unit");
        requireColumnAbsent(connection, "stock_balances", "commercial_unit");
        requireColumn(connection, "stock_locations", "kind");
        requireIndex(connection, "idx_balances_product");
        requireIndex(connection, "idx_balances_location");
        requireIndex(connection, "idx_balances_product_location");
        requireColumn(connection, "invoice_lines", "cout_unitaire_ht");
        requireColumn(connection, "invoice_lines", "cout_total_ht");
        requireColumn(connection, "invoice_lines", "cost_unit_amount_minor");
        requireColumn(connection, "invoice_lines", "cost_total_amount_minor");
        requireColumn(connection, "invoice_lines", "cost_currency_code");
        requireColumn(connection, "invoice_lines", "cost_currency_scale");
        requireColumn(connection, "invoice_lines", "cost_price_basis");
        requireColumn(connection, "invoice_lines", "cost_scale_policy_version");
        requireColumn(connection, "invoice_returns", "return_id");
        requireColumn(connection, "invoice_returns", "line_index");
        requireColumn(connection, "invoice_returns", "stock_movement_id");
        requireColumn(connection, "invoice_returns", "cancellation_movement_id");
        requireIndex(connection, "idx_invoice_returns_return_id");
        if (SQLiteSchemaSupport.tableExists(connection, "company_settings")) {
            requireColumn(connection, "company_settings", "fiscal_country");
        }
        requireColumn(connection, "invoice_lines", "tax_code");
        requireColumn(connection, "invoice_lines", "tax_name");
        requireColumn(connection, "invoice_lines", "tax_rate");
        requireColumn(connection, "invoice_lines", "tax_included_in_price");
        requireColumn(connection, "invoice_lines", "tax_treatment");
        requireColumn(connection, "invoice_lines", "prix_unitaire_exact");
        requireColumn(connection, "invoice_lines", "sous_total_exact");
        requireColumn(connection, "invoice_lines", "prix_unit_ht_exact");
        requireColumn(connection, "invoice_lines", "gross_ht_exact");
        requireColumn(connection, "invoice_lines", "net_ht_exact");
        requireColumn(connection, "invoice_lines", "vat_amount_exact");
        requireColumn(connection, "invoice_lines", "total_ttc_exact");
        requireColumn(connection, "invoices", "tax_summary_json");
        requireColumn(connection, "invoices", "montant_ht_exact");
        requireColumn(connection, "invoices", "tva_exact");
        requireColumn(connection, "invoices", "montant_ttc_exact");
        requireColumn(connection, "invoices", "remise_globale_exact");
        requireColumn(connection, "invoices", "montant_paye_exact");
        requireColumn(connection, "invoice_payments", "montant_exact");
        requireColumn(connection, "invoice_payments", "cumul_paye_exact");
        requireColumn(connection, "invoice_payments", "reste_apres_paiement_exact");
        requireColumn(connection, "invoice_payments", "montant_recu_exact");
        requireColumn(connection, "invoice_payments", "montant_rendu_exact");
        requireColumn(connection, "invoice_returns", "prix_unitaire_exact");
        requireColumn(connection, "invoice_returns", "montant_ht_retour_exact");
        requireColumn(connection, "invoice_returns", "montant_tva_retour_exact");
        requireColumn(connection, "invoice_returns", "montant_ttc_retour_exact");
        requireColumn(connection, "invoice_returns", "montant_avoir_exact");
        requireColumn(connection, "payment_ledger", "amount_exact");
        requireTable(connection, "invoice_tax_summary");
        requireIndex(connection, "idx_invoice_tax_summary_invoice_id");
        requireColumn(connection, "products", "tax_code");
        requireColumn(connection, "products", "pricing_schema_version");
        requireColumn(connection, "products", "prix_achat_minor");
        requireColumn(connection, "products", "prix_achat_currency");
        requireColumn(connection, "products", "prix_achat_scale");
        requireColumn(connection, "products", "prix_achat_basis");
        requireColumn(connection, "products", "prix_achat_scale_policy");
        requireColumn(connection, "products", "prix_vente_minor");
        requireColumn(connection, "products", "prix_vente_currency");
        requireColumn(connection, "products", "prix_vente_scale");
        requireColumn(connection, "products", "prix_vente_basis");
        requireColumn(connection, "products", "prix_vente_scale_policy");
        requireTrigger(connection, "trg_products_money_v2_insert");
        requireTrigger(connection, "trg_products_money_v2_update");
        requireTrigger(connection, "trg_products_money_v2_legacy_update");
        requireColumn(connection, "products", "unit_pricing_schema_version");
        requireTable(connection, "product_unit_pricing");
        requireIndex(connection, "idx_product_unit_pricing_product");
        requireTrigger(connection, "trg_product_unit_pricing_insert_guard");
        requireTrigger(connection, "trg_product_unit_pricing_update_guard");
        requireTrigger(connection, "trg_product_unit_pricing_no_legacy_downgrade");
        if (SQLiteSchemaSupport.tableExists(connection, "procurement_suppliers")) {
            requireColumn(connection, "procurement_suppliers", "matricule_fiscal");
            requireColumn(connection, "procurement_suppliers", "contact_email");
            requireColumn(connection, "procurement_suppliers", "phone");
        }
        if (SQLiteSchemaSupport.tableExists(connection, "invoices")) {
            requireColumn(connection, "invoices", "fournisseur_id");
            requireColumn(connection, "invoices", "fournisseur");
            requireColumn(connection, "invoices", "remise_globale");
            requireColumn(connection, "invoices", "stock_exit_processed");
        }
        if (SQLiteSchemaSupport.tableExists(connection, "payment_ledger")) {
            requireColumn(connection, "payment_ledger", "operation_type");
        }
        requireTable(connection, "agent_daily_sessions");
        requireColumn(connection, "agent_daily_sessions", "refund_count");
        requireColumn(connection, "agent_daily_sessions", "total_refund_amount");
        requireColumnDefinition(connection, "agent_daily_sessions", "refund_count", true, "0");
    }

    private void requireTable(Connection connection, String tableName) throws SQLException {
        if (!SQLiteSchemaSupport.tableExists(connection, tableName)) {
            throw new IllegalStateException("Required SQLite table is missing after migration: " + tableName);
        }
    }

    private void requireColumn(Connection connection, String tableName, String columnName) throws SQLException {
        if (!SQLiteSchemaSupport.columnExists(connection, tableName, columnName)) {
            throw new IllegalStateException("Required SQLite column is missing after migration: "
                    + tableName + "." + columnName);
        }
    }

    private void requireColumnAbsent(Connection connection, String tableName, String columnName) throws SQLException {
        if (SQLiteSchemaSupport.columnExists(connection, tableName, columnName)) {
            throw new IllegalStateException("Legacy SQLite column remains after migration: "
                    + tableName + "." + columnName);
        }
    }

    private void requireIndex(Connection connection, String indexName) throws SQLException {
        if (!SQLiteSchemaSupport.indexExists(connection, indexName)) {
            throw new IllegalStateException("Required SQLite index is missing after migration: " + indexName);
        }
    }

    private void requireUniqueIndex(Connection connection, String tableName, String indexName) throws SQLException {
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("PRAGMA index_list(\"" + tableName.replace("\"", "\"\"")
                     + "\")")) {
            while (result.next()) {
                if (indexName.equals(result.getString("name")) && result.getInt("unique") == 1) return;
            }
        }
        throw new IllegalStateException("Required unique SQLite index is missing after migration: " + indexName);
    }

    private void requireColumnDefinition(
            Connection connection,
            String tableName,
            String columnName,
            boolean notNull,
            String defaultValue
    ) throws SQLException {
        try (var statement = connection.createStatement();
             var result = statement.executeQuery("PRAGMA table_info(\"" + tableName.replace("\"", "\"\"")
                     + "\")")) {
            while (result.next()) {
                if (columnName.equals(result.getString("name"))) {
                    boolean actualNotNull = result.getInt("notnull") == 1;
                    String actualDefault = result.getString("dflt_value");
                    if (actualNotNull == notNull && defaultValue.equals(actualDefault)) return;
                    throw new IllegalStateException("SQLite column definition mismatch after migration: "
                            + tableName + "." + columnName + " (expected notNull=" + notNull
                            + ", default=" + defaultValue + ", got notNull=" + actualNotNull
                            + ", default=" + actualDefault + ")");
                }
            }
        }
        throw new IllegalStateException("Required SQLite column is missing after migration: "
                + tableName + "." + columnName);
    }

    private void requireTrigger(Connection connection, String triggerName) throws SQLException {
        try (var statement = connection.prepareStatement(
                "select 1 from sqlite_master where type = 'trigger' and name = ?")) {
            statement.setString(1, triggerName);
            try (var result = statement.executeQuery()) {
                if (!result.next()) {
                    throw new IllegalStateException("Required SQLite trigger is missing after migration: "
                            + triggerName);
                }
            }
        }
    }

    private boolean isSQLite(Connection connection) throws SQLException {
        DatabaseMetaData metaData = connection.getMetaData();
        String url = metaData.getURL();
        return url != null && url.startsWith("jdbc:sqlite:");
    }

    private void configureConnection(Connection connection) throws SQLException {
        SQLiteSchemaSupport.execute(connection, "pragma busy_timeout = 10000");
    }

    private void rollbackQuietly(Connection connection) {
        try {
            connection.rollback();
        } catch (SQLException e) {
            logger.warn("Rollback after SQLite migration failure also failed: {}", e.getMessage());
        }
    }
}
