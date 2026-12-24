package ch.sghaier.mystocky.services.database;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;

@Component
public class V3_LegacySchemaCleanupMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 3;
    }

    @Override
    public String description() {
        return "Upgrade stock balances to commercial units and clean legacy RC1 columns";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        migrateStockBalances(connection);
        applyCanonicalSchema(connection);
        migrateStockLocations(connection);
        migratePricing(connection);
        migrateCompanySettings(connection);
        ensureProductUnitThresholds(connection);
    }

    private void applyCanonicalSchema(Connection connection) {
        ScriptUtils.executeSqlScript(
                connection,
                new EncodedResource(new ClassPathResource("schema.sql"), StandardCharsets.UTF_8)
        );
    }

    private void migrateStockBalances(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "stock_balances")) {
            return;
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "stock_balances", "commercial_unit")) {
            SQLiteSchemaSupport.execute(connection,
                "alter table stock_balances add column commercial_unit varchar(50) default 'piece' not null");
            if (SQLiteSchemaSupport.columnExists(connection, "stock_balances", "unit_name")) {
                SQLiteSchemaSupport.execute(connection,
                    "update stock_balances set commercial_unit = coalesce(nullif(unit_name, ''), 'piece')");
            }
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "stock_balances", "location_id")) {
            SQLiteSchemaSupport.execute(connection, "alter table stock_balances add column location_id varchar(255)");
            if (SQLiteSchemaSupport.columnExists(connection, "stock_balances", "location_code")) {
                SQLiteSchemaSupport.execute(connection,
                    "update stock_balances set location_id = location_code where location_id is null or location_id = ''");
            }
        }

        SQLiteSchemaSupport.dropIndexIfExists(connection, "idx_balances_product_location");
        SQLiteSchemaSupport.execute(connection,
            "create index if not exists idx_balances_product on stock_balances(product_id)");
        SQLiteSchemaSupport.execute(connection,
            "create index if not exists idx_balances_location on stock_balances(location_id)");
        SQLiteSchemaSupport.execute(connection,
            "create unique index if not exists idx_balances_product_location_unit "
                    + "on stock_balances(product_id, location_id, commercial_unit)");
    }

    private void migrateStockLocations(Connection connection) throws Exception {
        if (SQLiteSchemaSupport.tableExists(connection, "stock_locations")
                && !SQLiteSchemaSupport.columnExists(connection, "stock_locations", "kind")) {
            SQLiteSchemaSupport.execute(connection, "alter table stock_locations add column kind varchar(255)");
        }
    }

    private void migratePricing(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "product_pricing")) {
            return;
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "product_pricing", "prix_vente")
                && SQLiteSchemaSupport.columnExists(connection, "product_pricing", "prix_vente_taxe")) {
            SQLiteSchemaSupport.execute(connection, "alter table product_pricing add column prix_vente float");
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "product_pricing", "prix_achat")
                && SQLiteSchemaSupport.columnExists(connection, "product_pricing", "prix_achat_ht")) {
            SQLiteSchemaSupport.execute(connection, "alter table product_pricing add column prix_achat float");
            SQLiteSchemaSupport.execute(connection,
                "update product_pricing set prix_achat = prix_achat_ht where prix_achat is null or prix_achat = 0");
        }
        if (SQLiteSchemaSupport.columnExists(connection, "product_pricing", "prix_vente_taxe")
                && SQLiteSchemaSupport.columnExists(connection, "product_pricing", "prix_vente")) {
            SQLiteSchemaSupport.execute(connection,
                "update product_pricing set prix_vente = prix_vente_taxe where prix_vente is null or prix_vente = 0");
        }

        SQLiteSchemaSupport.dropColumnIfExists(connection, "product_pricing", "prix_vente_taxe");
        SQLiteSchemaSupport.dropColumnIfExists(connection, "product_pricing", "prix_achat_ht");
    }

    private void migrateCompanySettings(Connection connection) throws Exception {
        if (SQLiteSchemaSupport.tableExists(connection, "company_settings")
                && !SQLiteSchemaSupport.columnExists(connection, "company_settings", "email")) {
            SQLiteSchemaSupport.execute(connection, "alter table company_settings add column email varchar(255)");
        }
    }

    private void ensureProductUnitThresholds(Connection connection) throws Exception {
        SQLiteSchemaSupport.execute(connection,
            "create table if not exists product_unit_thresholds ("
                    + "product_id varchar(255) not null, "
                    + "unit varchar(50) not null, "
                    + "quantite_min decimal(19,2), "
                    + "quantite_max decimal(19,2), "
                    + "notes text, "
                    + "created_at timestamp not null, "
                    + "updated_at timestamp not null, "
                    + "primary key (product_id, unit))");
    }
}
