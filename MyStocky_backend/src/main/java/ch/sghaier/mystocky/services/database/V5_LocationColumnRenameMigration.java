package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

@Component
public class V5_LocationColumnRenameMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 5;
    }

    @Override
    public String description() {
        return "Rename warehouse_code to location_code in inventory_sessions and inventory_reservations; rename warehouse_scope to location_scope in intent_logs";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        SQLiteSchemaSupport.renameColumnIfExists(connection, "inventory_sessions", "warehouse_code", "location_code");
        SQLiteSchemaSupport.renameColumnIfExists(connection, "inventory_reservations", "warehouse_code", "location_code");
        SQLiteSchemaSupport.renameColumnIfExists(connection, "intent_logs", "warehouse_scope", "location_scope");
    }
}
