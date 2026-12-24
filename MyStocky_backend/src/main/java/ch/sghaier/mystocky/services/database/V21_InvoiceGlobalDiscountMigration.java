package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Connection;

/** Adds the invoice-level gross-TTC discount without removing legacy line columns. */
@Component
public class V21_InvoiceGlobalDiscountMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V21_InvoiceGlobalDiscountMigration.class);

    @Override
    public int version() { return 21; }

    @Override
    public String description() { return "Add invoice-level global discount"; }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoices")) {
            log.info("V21: invoices table does not exist yet — skipping");
            return;
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "invoices", "remise_globale")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE invoices ADD COLUMN remise_globale NUMERIC(19,3) NOT NULL DEFAULT 0");
            log.info("V21: Added remise_globale to invoices");
        }
    }
}
