package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;

@Component
public class V31_InvoiceExactFinancialSnapshotsMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 31;
    }

    @Override
    public String description() {
        return "Add exact invoice financial snapshots and tax treatment";
    }

    @Override
    public void migrate(Connection connection) throws SQLException {
        addColumns(connection, "invoices", List.of(
                "montant_ht_exact",
                "tva_exact",
                "montant_ttc_exact",
                "remise_globale_exact",
                "montant_paye_exact"
        ));
        addColumns(connection, "invoice_lines", List.of(
                "prix_unitaire_exact",
                "sous_total_exact",
                "prix_unit_ht_exact",
                "gross_ht_exact",
                "net_ht_exact",
                "vat_amount_exact",
                "total_ttc_exact",
                "tax_treatment"
        ));
    }

    private void addColumns(Connection connection, String table, List<String> columns) throws SQLException {
        if (!SQLiteSchemaSupport.tableExists(connection, table)) {
            return;
        }
        for (String column : columns) {
            if (!SQLiteSchemaSupport.columnExists(connection, table, column)) {
                SQLiteSchemaSupport.execute(
                        connection,
                        "ALTER TABLE " + table + " ADD COLUMN " + column + " TEXT"
                );
            }
        }
    }
}
