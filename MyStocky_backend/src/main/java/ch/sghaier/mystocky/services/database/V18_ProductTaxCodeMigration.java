package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;

/**
 * V18 : Ajoute la colonne {@code tax_code} sur {@code products} (S20.2-C — Product Tax Assignment).
 *
 * <ul>
 *   <li>Ajoute {@code tax_code VARCHAR(50)} nullable.</li>
 *   <li>Backfill depuis {@code taux_tva} existant : mapping 0.19→TVA_19, 0.13→TVA_13, 0.07→TVA_7, 0.00→EXO_0.</li>
 *   <li>Produits sans taux_tva ou taux inconnu → NULL (jamais inventé).</li>
 * </ul>
 */
@Component
public class V18_ProductTaxCodeMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V18_ProductTaxCodeMigration.class);

    @Override
    public int version() {
        return 18;
    }

    @Override
    public String description() {
        return "Add tax_code column to products for Product Tax Assignment (S20.2-C)";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "products")) {
            log.info("V18: products table does not exist yet — skipping");
            return;
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "products", "tax_code")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE products ADD COLUMN tax_code VARCHAR(50)");
            log.info("V18: Added column tax_code to products");
        }

        int updated = 0;
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "SELECT id, taux_tva FROM products WHERE tax_code IS NULL")) {
            while (rs.next()) {
                String id = rs.getString("id");
                String tauxTvaStr = rs.getString("taux_tva");
                String taxCode = resolveTaxCode(tauxTvaStr);
                if (taxCode != null) {
                    try (var ps = connection.prepareStatement(
                            "UPDATE products SET tax_code = ? WHERE id = ?")) {
                        ps.setString(1, taxCode);
                        ps.setString(2, id);
                        ps.executeUpdate();
                    }
                    updated++;
                }
            }
        }
        log.info("V18: Backfilled tax_code for {} product(s)", updated);
    }

    private String resolveTaxCode(String tauxTvaStr) {
        if (tauxTvaStr == null || tauxTvaStr.isBlank()) {
            return null; // NULL taux → pas inventé
        }
        try {
            double tauxTva = Double.parseDouble(tauxTvaStr.trim());
            if (Math.abs(tauxTva - 0.190) < 0.001) return "TVA_19";
            if (Math.abs(tauxTva - 0.130) < 0.001) return "TVA_13";
            if (Math.abs(tauxTva - 0.070) < 0.001) return "TVA_7";
            if (Math.abs(tauxTva) < 0.001) return "EXO_0";
            return null; // taux inconnu → pas inventé
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
