package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import org.springframework.stereotype.Component;

@Component
public class V33_PurchaseReturnStockTraceabilityMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 33;
    }

    @Override
    public String description() {
        return "Persist stock movement links and source line for invoice returns";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoice_returns")) return;
        addColumn(connection, "line_index", "integer");
        addColumn(connection, "stock_movement_id", "text");
        addColumn(connection, "cancellation_movement_id", "text");
    }

    private void addColumn(Connection connection, String column, String type) throws Exception {
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_returns", column)) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE invoice_returns ADD COLUMN " + column + " " + type);
        }
    }
}
