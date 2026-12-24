package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import org.springframework.stereotype.Component;

@Component
public class V24_PaymentLedgerOperationTypeMigration implements SQLiteSchemaMigration {
    @Override
    public int version() {
        return 24;
    }

    @Override
    public String description() {
        return "Add the optional operation type expected by payment ledger reads";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "payment_ledger")) {
            return;
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "payment_ledger", "operation_type")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE payment_ledger ADD COLUMN operation_type varchar(255)");
        }
    }
}
