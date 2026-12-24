package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

/** Enforces complete Money v2 metadata and reference bases on products. */
@Component
public class V30_MoneyV2ProductPricingConstraintsMigration implements SQLiteSchemaMigration {
    private static final String PURCHASE_POLICY_SCALE =
            "NEW.prix_achat_scale_policy = 'money-scale-v1' AND ("
                    + "(NEW.prix_achat_currency IN ('TND', 'LYD', 'KWD') AND NEW.prix_achat_scale = 3) OR "
                    + "(NEW.prix_achat_currency IN ('EUR', 'USD', 'GBP', 'CHF', 'CAD', 'MAD', 'DZD', 'EGP', "
                    + "'SAR', 'AED', 'QAR', 'NGN', 'ZAR', 'MRU') AND NEW.prix_achat_scale = 2) OR "
                    + "(NEW.prix_achat_currency IN ('XOF', 'XAF') AND NEW.prix_achat_scale = 0))";
    private static final String SALE_POLICY_SCALE =
            "NEW.prix_vente_scale_policy = 'money-scale-v1' AND ("
                    + "(NEW.prix_vente_currency IN ('TND', 'LYD', 'KWD') AND NEW.prix_vente_scale = 3) OR "
                    + "(NEW.prix_vente_currency IN ('EUR', 'USD', 'GBP', 'CHF', 'CAD', 'MAD', 'DZD', 'EGP', "
                    + "'SAR', 'AED', 'QAR', 'NGN', 'ZAR', 'MRU') AND NEW.prix_vente_scale = 2) OR "
                    + "(NEW.prix_vente_currency IN ('XOF', 'XAF') AND NEW.prix_vente_scale = 0))";
    private static final String PURCHASE_COMPLETE_OR_ABSENT =
            "(NEW.prix_achat_minor IS NULL AND NEW.prix_achat_currency IS NULL AND NEW.prix_achat_scale IS NULL "
                    + "AND NEW.prix_achat_basis IS NULL AND NEW.prix_achat_scale_policy IS NULL) OR "
                    + "(NEW.prix_achat_minor IS NOT NULL AND NEW.prix_achat_currency IS NOT NULL "
                    + "AND typeof(NEW.prix_achat_minor) = 'integer' AND NEW.prix_achat_scale IS NOT NULL "
                    + "AND NEW.prix_achat_minor >= 0 AND NEW.prix_achat_basis = 'HT' "
                    + "AND " + PURCHASE_POLICY_SCALE + ")";
    private static final String SALE_COMPLETE_OR_ABSENT =
            "(NEW.prix_vente_minor IS NULL AND NEW.prix_vente_currency IS NULL AND NEW.prix_vente_scale IS NULL "
                    + "AND NEW.prix_vente_basis IS NULL AND NEW.prix_vente_scale_policy IS NULL) OR "
                    + "(NEW.prix_vente_minor IS NOT NULL AND NEW.prix_vente_currency IS NOT NULL "
                    + "AND typeof(NEW.prix_vente_minor) = 'integer' AND NEW.prix_vente_scale IS NOT NULL "
                    + "AND NEW.prix_vente_minor >= 0 AND NEW.prix_vente_basis = 'TTC' "
                    + "AND " + SALE_POLICY_SCALE + ")";
    private static final String VALID_PRICING_STATE =
            "NEW.pricing_schema_version IN (1, 2) "
                    + "AND ((NEW.pricing_schema_version = 1 AND "
                    + "NEW.prix_achat_minor IS NULL AND NEW.prix_achat_currency IS NULL AND NEW.prix_achat_scale IS NULL "
                    + "AND NEW.prix_achat_basis IS NULL AND NEW.prix_achat_scale_policy IS NULL "
                    + "AND NEW.prix_vente_minor IS NULL AND NEW.prix_vente_currency IS NULL AND NEW.prix_vente_scale IS NULL "
                    + "AND NEW.prix_vente_basis IS NULL AND NEW.prix_vente_scale_policy IS NULL) "
                    + "OR (NEW.pricing_schema_version = 2 AND (" + PURCHASE_COMPLETE_OR_ABSENT
                    + ") AND (" + SALE_COMPLETE_OR_ABSENT + ")))";

    @Override
    public int version() {
        return 30;
    }

    @Override
    public String description() {
        return "Enforce complete Money v2 product pricing metadata";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "products")) return;

        SQLiteSchemaSupport.execute(connection,
                "CREATE TRIGGER IF NOT EXISTS trg_products_money_v2_insert "
                        + "BEFORE INSERT ON products WHEN COALESCE((" + VALID_PRICING_STATE + "), 0) = 0 "
                        + "BEGIN SELECT RAISE(ABORT, 'Invalid Money v2 product pricing state'); END");
        SQLiteSchemaSupport.execute(connection,
                "CREATE TRIGGER IF NOT EXISTS trg_products_money_v2_update "
                        + "BEFORE UPDATE OF pricing_schema_version, prix_achat_minor, prix_achat_currency, "
                        + "prix_achat_scale, prix_achat_basis, prix_achat_scale_policy, prix_vente_minor, "
                        + "prix_vente_currency, prix_vente_scale, prix_vente_basis, prix_vente_scale_policy "
                        + "ON products WHEN COALESCE((" + VALID_PRICING_STATE + "), 0) = 0 "
                        + "BEGIN SELECT RAISE(ABORT, 'Invalid Money v2 product pricing state'); END");
        SQLiteSchemaSupport.execute(connection,
                "CREATE TRIGGER IF NOT EXISTS trg_products_money_v2_legacy_update "
                        + "BEFORE UPDATE OF prix_achat, prix_vente ON products "
                + "WHEN (OLD.pricing_schema_version = 2 OR NEW.pricing_schema_version = 2) AND "
                        + "(NEW.prix_achat IS NOT OLD.prix_achat OR NEW.prix_vente IS NOT OLD.prix_vente) "
                        + "BEGIN SELECT RAISE(ABORT, 'Legacy pricing writes are disabled for Money v2 products'); END");
    }
}
