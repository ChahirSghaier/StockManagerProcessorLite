package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.Statement;

@Component
public class V14_AddInvoiceLineCostColumnsMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 14;
    }

    @Override
    public String description() {
        return "Add cout_unitaire_ht and cout_total_ht columns to invoice_lines";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoice_lines")) {
            return;
        }

        try (Statement stmt = connection.createStatement()) {
            if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "cout_unitaire_ht")) {
                stmt.executeUpdate("ALTER TABLE invoice_lines ADD COLUMN cout_unitaire_ht decimal(19,4)");
            }
            if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "cout_total_ht")) {
                stmt.executeUpdate("ALTER TABLE invoice_lines ADD COLUMN cout_total_ht decimal(19,4)");
            }
        }
    }
}
