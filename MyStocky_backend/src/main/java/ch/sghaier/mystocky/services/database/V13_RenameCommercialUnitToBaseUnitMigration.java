package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.Statement;

@Component
public class V13_RenameCommercialUnitToBaseUnitMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 13;
    }

    @Override
    public String description() {
        return "Rename commercial_unit to base_unit and simplify UNIQUE constraint to (product_id, location_id)";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "stock_balances")) {
            return;
        }

        // Fresh installs already have base_unit from schema.sql — skip rename
        if (SQLiteSchemaSupport.columnExists(connection, "stock_balances", "base_unit")) {
            // Just ensure the index is correct
            SQLiteSchemaSupport.dropIndexIfExists(connection, "idx_balances_product_location_unit");
            try (Statement stmt = connection.createStatement()) {
                stmt.executeUpdate(
                    "CREATE UNIQUE INDEX IF NOT EXISTS idx_balances_product_location " +
                    "ON stock_balances(product_id, location_id)"
                );
            }
            return;
        }

        try (Statement stmt = connection.createStatement()) {
            // 1. Rename column commercial_unit → base_unit
            SQLiteSchemaSupport.renameColumnIfExists(connection, "stock_balances", "commercial_unit", "base_unit");

            // 2. Drop old 3-column unique index
            SQLiteSchemaSupport.dropIndexIfExists(connection, "idx_balances_product_location_unit");

            // 3. Create new 2-column unique index
            stmt.executeUpdate(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_balances_product_location " +
                "ON stock_balances(product_id, location_id)"
            );
        }
    }
}
