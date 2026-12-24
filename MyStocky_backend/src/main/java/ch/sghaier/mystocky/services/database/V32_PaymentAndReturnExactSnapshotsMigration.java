package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class V32_PaymentAndReturnExactSnapshotsMigration implements SQLiteSchemaMigration {
    @Override
    public int version() {
        return 32;
    }

    @Override
    public String description() {
        return "Add exact payment, refund, and return financial snapshots";
    }

    @Override
    public void migrate(Connection connection) throws SQLException {
        addColumns(connection, "invoice_payments", List.of(
                "montant_exact",
                "cumul_paye_exact",
                "reste_apres_paiement_exact",
                "montant_recu_exact",
                "montant_rendu_exact"
        ));
        addColumns(connection, "invoice_returns", List.of(
                "prix_unitaire_exact",
                "montant_ht_retour_exact",
                "montant_tva_retour_exact",
                "montant_ttc_retour_exact",
                "montant_avoir_exact"
        ));
        addColumns(connection, "payment_ledger", List.of("amount_exact"));
    }

    private void addColumns(Connection connection, String table, List<String> columns) throws SQLException {
        if (!SQLiteSchemaSupport.tableExists(connection, table)) return;
        for (String column : columns) {
            if (!SQLiteSchemaSupport.columnExists(connection, table, column)) {
                SQLiteSchemaSupport.execute(connection,
                        "ALTER TABLE " + table + " ADD COLUMN " + column + " TEXT");
            }
        }
    }
}
