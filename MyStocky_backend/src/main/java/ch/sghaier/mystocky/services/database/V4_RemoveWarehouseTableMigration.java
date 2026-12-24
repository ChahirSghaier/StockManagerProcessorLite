package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

@Component
public class V4_RemoveWarehouseTableMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 4;
    }

    @Override
    public String description() {
        return "Remove warehouses table and warehouse_id from stock_locations";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        SQLiteSchemaSupport.dropIndexIfExists(connection, "idx_locations_warehouse");
        SQLiteSchemaSupport.dropColumnIfExists(connection, "stock_locations", "warehouse_id");
        SQLiteSchemaSupport.execute(connection, "drop table if exists warehouses");
    }
}
