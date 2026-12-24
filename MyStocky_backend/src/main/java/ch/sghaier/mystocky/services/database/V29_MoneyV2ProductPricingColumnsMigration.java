package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Connection;

/**
 * V29 : Persistance opérationnelle Money v2 (ADR-010 / P2.3b).
 *
 * Ajout additif et non-destructif sur la table {@code products} :
 * <ul>
 *   <li>{@code pricing_schema_version INTEGER NOT NULL DEFAULT 1} : discriminant d'état (1 = V1_LEGACY, 2 = V2_MANAGED)</li>
 *   <li>Attributs Money v2 achat (nullable) : {@code prix_achat_minor INTEGER}, {@code prix_achat_currency TEXT},
 *       {@code prix_achat_scale INTEGER}, {@code prix_achat_basis TEXT}, {@code prix_achat_scale_policy TEXT}</li>
 *   <li>Attributs Money v2 vente (nullable) : {@code prix_vente_minor INTEGER}, {@code prix_vente_currency TEXT},
 *       {@code prix_vente_scale INTEGER}, {@code prix_vente_basis TEXT}, {@code prix_vente_scale_policy TEXT}</li>
 * </ul>
 *
 * Ne modifie aucune colonne historique, n'effectue aucun backfill et préserve l'état V1_LEGACY par défaut.
 */
@Component
public class V29_MoneyV2ProductPricingColumnsMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V29_MoneyV2ProductPricingColumnsMigration.class);

    @Override
    public int version() {
        return 29;
    }

    @Override
    public String description() {
        return "Add Money v2 canonical columns and pricing_schema_version to products";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "products")) {
            log.info("V29: products table does not exist — skipping");
            return;
        }

        addColumnIfNotExists(connection, "pricing_schema_version", "INTEGER NOT NULL DEFAULT 1");

        // Composante Achat Money v2
        addColumnIfNotExists(connection, "prix_achat_minor", "INTEGER");
        addColumnIfNotExists(connection, "prix_achat_currency", "TEXT");
        addColumnIfNotExists(connection, "prix_achat_scale", "INTEGER");
        addColumnIfNotExists(connection, "prix_achat_basis", "TEXT");
        addColumnIfNotExists(connection, "prix_achat_scale_policy", "TEXT");

        // Composante Vente Money v2
        addColumnIfNotExists(connection, "prix_vente_minor", "INTEGER");
        addColumnIfNotExists(connection, "prix_vente_currency", "TEXT");
        addColumnIfNotExists(connection, "prix_vente_scale", "INTEGER");
        addColumnIfNotExists(connection, "prix_vente_basis", "TEXT");
        addColumnIfNotExists(connection, "prix_vente_scale_policy", "TEXT");
    }

    private void addColumnIfNotExists(Connection connection, String column, String definition) throws Exception {
        if (!SQLiteSchemaSupport.columnExists(connection, "products", column)) {
            SQLiteSchemaSupport.execute(connection, "ALTER TABLE products ADD COLUMN " + column + " " + definition);
            log.info("V29: Added column {} to products", column);
        }
    }
}
