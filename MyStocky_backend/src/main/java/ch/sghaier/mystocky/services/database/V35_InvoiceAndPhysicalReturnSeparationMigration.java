package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import org.springframework.stereotype.Component;

@Component
public class V35_InvoiceAndPhysicalReturnSeparationMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 35;
    }

    @Override
    public String description() {
        return "Separate financial invoice returns from linked physical stock returns";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (SQLiteSchemaSupport.tableExists(connection, "invoice_returns")) {
            addColumn(connection, "invoice_returns", "stock_movement_applied", "integer not null default 1");
        }
        if (SQLiteSchemaSupport.tableExists(connection, "return_order_lines")) {
            addColumn(connection, "return_order_lines", "source_invoice_return_id", "text");
            SQLiteSchemaSupport.execute(connection,
                    "CREATE INDEX IF NOT EXISTS idx_return_order_lines_invoice_return "
                            + "ON return_order_lines(source_invoice_return_id)");
        }
    }

    private void addColumn(Connection connection, String table, String column, String type) throws Exception {
        if (!SQLiteSchemaSupport.columnExists(connection, table, column)) {
            SQLiteSchemaSupport.execute(connection, "ALTER TABLE " + table + " ADD COLUMN " + column + " " + type);
        }
    }
}
