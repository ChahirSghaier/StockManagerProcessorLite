package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.SQLException;

/**
 * V11 : persiste le lien de traçabilité achat→vente {@code source_purchase_invoice_id}
 * sur {@code invoice_lines} (S11.4-J / J1). La ligne de vente référençait déjà ce document
 * d'achat source en mémoire (DTO → entité → export/signature), mais la colonne n'existait
 * pas en base : le lien disparaissait dès la première écriture/relecture.
 * Aucun backfill possible (donnée transitoire) — la colonne part vide.
 */
@Component
public class V11_SourcePurchaseTraceabilityMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 11;
    }

    @Override
    public String description() {
        return "Add source_purchase_invoice_id to invoice_lines for purchase-to-sale traceability";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoice_lines")) {
            return;
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "source_purchase_invoice_id")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table invoice_lines add column source_purchase_invoice_id varchar(255)");
        }
    }
}
