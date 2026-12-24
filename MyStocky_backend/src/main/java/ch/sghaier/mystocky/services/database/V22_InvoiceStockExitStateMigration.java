package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Connection;

/** Tracks whether a sale invoice has already produced its stock EXIT. */
@Component
public class V22_InvoiceStockExitStateMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V22_InvoiceStockExitStateMigration.class);

    @Override
    public int version() { return 22; }

    @Override
    public String description() { return "Track invoice stock EXIT state"; }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoices")) {
            log.info("V22: invoices table does not exist yet — skipping");
            return;
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "invoices", "stock_exit_processed")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE invoices ADD COLUMN stock_exit_processed BOOLEAN NOT NULL DEFAULT 0");
        }

        if (SQLiteSchemaSupport.tableExists(connection, "stock_movements")
                && SQLiteSchemaSupport.columnExists(connection, "stock_movements", "reference_id")
                && SQLiteSchemaSupport.columnExists(connection, "stock_movements", "type")
                && SQLiteSchemaSupport.columnExists(connection, "invoices", "type")
                && SQLiteSchemaSupport.columnExists(connection, "invoices", "numero_facture")) {
            SQLiteSchemaSupport.execute(connection,
                    "UPDATE invoices SET stock_exit_processed = 1 "
                            + "WHERE type = 'VENTE' AND EXISTS ("
                            + "SELECT 1 FROM stock_movements m WHERE m.type = 'EXIT' "
                            + "AND (m.reference_id = invoices.id "
                            + "OR (invoices.numero_facture IS NOT NULL AND m.reference_id = invoices.numero_facture))"
                            + ")");
        }
        log.info("V22: Added/backfilled stock_exit_processed on invoices");
    }
}
