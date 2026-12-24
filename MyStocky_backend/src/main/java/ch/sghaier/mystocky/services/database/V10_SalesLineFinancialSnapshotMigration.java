package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;

/**
 * V10 : ajoute les colonnes DECIMAL(19,4) du relevé financier sur {@code invoice_lines} (S11.4-C —
 * LigneFacture = snapshot financier ; D8 : additif, colonnes legacy float conservées).
 * Backfill : reconstruction déterministe à partir des données disponibles (sous_total = HT recalculé,
 * taux_tva = taux actuellement persisté) — aucune garantie sur le taux historiquement appliqué.
 */
@Component
public class V10_SalesLineFinancialSnapshotMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 10;
    }

    @Override
    public String description() {
        return "Add DECIMAL financial snapshot columns to invoice_lines";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoice_lines")) {
            return;
        }

        addColumnIfMissing(connection, "prix_unit_ht", "decimal(19,4)");
        addColumnIfMissing(connection, "gross_ht", "decimal(19,4)");
        addColumnIfMissing(connection, "discount_amount", "decimal(19,4)");
        addColumnIfMissing(connection, "net_ht", "decimal(19,4)");
        addColumnIfMissing(connection, "vat_amount", "decimal(19,4)");
        addColumnIfMissing(connection, "total_ttc", "decimal(19,4)");

        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "net_ht")) {
            return;
        }

        backfillLegacyLines(connection);
    }

    private void addColumnIfMissing(Connection connection, String columnName, String type) throws SQLException {
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", columnName)) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table invoice_lines add column " + columnName + " " + type);
        }
    }

    private void backfillLegacyLines(Connection connection) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement(
                "update invoice_lines set "
                        + "prix_unit_ht = case "
                        + "  when quantite is not null and quantite > 0 and sous_total is not null "
                        + "    then sous_total / quantite "
                        + "  else prix_unitaire end, "
                        + "gross_ht = case "
                        + "  when quantite is not null and quantite > 0 and sous_total is not null "
                        + "    then (sous_total / quantite) * quantite "
                        + "  else prix_unitaire * quantite end, "
                        + "discount_amount = 0, "
                        + "net_ht = sous_total, "
                        + "vat_amount = case "
                        + "  when tva_applicable then sous_total * coalesce(taux_tva, 0) "
                        + "  else 0 end, "
                        + "total_ttc = case "
                        + "  when tva_applicable then sous_total + sous_total * coalesce(taux_tva, 0) "
                        + "  else sous_total end "
                        + "where net_ht is null")) {
            ps.executeUpdate();
        }
    }
}
