package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import org.springframework.stereotype.Component;

@Component
public class V27_InvoiceReturnStableIdentityMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 27;
    }

    @Override
    public String description() {
        return "Add stable public identities to invoice returns";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoice_returns")) {
            return;
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_returns", "return_id")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE invoice_returns ADD COLUMN return_id text");
        }
        SQLiteSchemaSupport.execute(connection,
                "UPDATE invoice_returns SET return_id = 'LEGACY-RETURN-' || id "
                        + "WHERE return_id IS NULL OR trim(return_id) = ''");
        SQLiteSchemaSupport.execute(connection,
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_invoice_returns_return_id "
                        + "ON invoice_returns(return_id)");
    }
}
