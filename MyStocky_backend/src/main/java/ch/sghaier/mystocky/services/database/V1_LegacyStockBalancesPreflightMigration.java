package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

@Component
public class V1_LegacyStockBalancesPreflightMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 1;
    }

    @Override
    public String description() {
        return "Prepare legacy stock_balances for canonical schema bootstrap";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "stock_balances")) {
            return;
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "stock_balances", "location_id")) {
            SQLiteSchemaSupport.execute(connection, "alter table stock_balances add column location_id varchar(255)");
            if (SQLiteSchemaSupport.columnExists(connection, "stock_balances", "location_code")) {
                SQLiteSchemaSupport.execute(connection,
                    "update stock_balances set location_id = location_code where location_id is null or location_id = ''");
            }
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "stock_balances", "commercial_unit")) {
            SQLiteSchemaSupport.execute(connection,
                "alter table stock_balances add column commercial_unit varchar(50) default 'piece' not null");
            if (SQLiteSchemaSupport.columnExists(connection, "stock_balances", "unit_name")) {
                SQLiteSchemaSupport.execute(connection,
                    "update stock_balances set commercial_unit = coalesce(nullif(unit_name, ''), 'piece')");
            }
        }

        SQLiteSchemaSupport.dropIndexIfExists(connection, "idx_balances_product_location");
    }
}
