package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Connection;

/**
 * V20 : Ajoute les colonnes {@code fournisseur_id} et {@code fournisseur}
 * sur {@code invoices} (S21-C2 — Supplier ↔ Facture ACHAT Identity).
 *
 * <p>Aucun backfill. Les factures historiques conservent {@code NULL} pour les deux colonnes.</p>
 */
@Component
public class V20_SupplierInvoiceIdentityMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V20_SupplierInvoiceIdentityMigration.class);

    @Override
    public int version() { return 20; }

    @Override
    public String description() {
        return "Add fournisseur_id, fournisseur to invoices (S21-C2 — Supplier Identity)";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoices")) {
            log.info("V20: invoices table does not exist yet — skipping");
            return;
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "invoices", "fournisseur_id")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE invoices ADD COLUMN fournisseur_id VARCHAR(36)");
            log.info("V20: Added column fournisseur_id to invoices");
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "invoices", "fournisseur")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE invoices ADD COLUMN fournisseur VARCHAR(255)");
            log.info("V20: Added column fournisseur to invoices");
        }
    }
}
