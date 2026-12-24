package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

/** Adds an exact, additive store for qualified additional-unit Money v2 prices. */
@Component
public class V37_ProductUnitPricingMoneyV2Migration implements SQLiteSchemaMigration {
    @Override
    public int version() { return 37; }

    @Override
    public String description() { return "Create exact versioned Money v2 unit pricing storage"; }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (SQLiteSchemaSupport.tableExists(connection, "products")
                && !SQLiteSchemaSupport.columnExists(connection, "products", "unit_pricing_schema_version")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE products ADD COLUMN unit_pricing_schema_version INTEGER NOT NULL DEFAULT 1 "
                            + "CHECK (unit_pricing_schema_version IN (1, 2))");
        }

        SQLiteSchemaSupport.execute(connection,
                "CREATE TABLE IF NOT EXISTS product_unit_pricing ("
                        + "id TEXT NOT NULL PRIMARY KEY, "
                        + "product_id TEXT NOT NULL, "
                        + "unit_code TEXT NOT NULL, "
                        + "price_kind TEXT NOT NULL CHECK (price_kind IN ('PURCHASE', 'SALE')), "
                        + "amount_minor INTEGER NOT NULL CHECK (typeof(amount_minor) = 'integer' AND amount_minor >= 0), "
                        + "currency_code TEXT NOT NULL CHECK (length(currency_code) = 3 AND currency_code = upper(currency_code)), "
                        + "currency_scale INTEGER NOT NULL CHECK (currency_scale BETWEEN 0 AND 6), "
                        + "price_basis TEXT NOT NULL CHECK ((price_kind = 'PURCHASE' AND price_basis = 'HT') "
                        + "OR (price_kind = 'SALE' AND price_basis = 'TTC')), "
                        + "scale_policy_version TEXT NOT NULL CHECK (scale_policy_version = 'money-scale-v1'), "
                        + "CONSTRAINT uk_product_unit_pricing_product_unit_kind UNIQUE (product_id, unit_code, price_kind), "
                        + "CONSTRAINT fk_product_unit_pricing_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE, "
                        + "CHECK (((currency_code IN ('TND', 'LYD', 'KWD') AND currency_scale = 3) OR "
                        + "(currency_code IN ('EUR', 'USD', 'GBP', 'CHF', 'CAD', 'MAD', 'DZD', 'EGP', 'SAR', 'AED', 'QAR', 'NGN', 'ZAR', 'MRU') AND currency_scale = 2) OR "
                        + "(currency_code IN ('XOF', 'XAF') AND currency_scale = 0)))"
                        + ")");
        SQLiteSchemaSupport.execute(connection,
                "CREATE INDEX IF NOT EXISTS idx_product_unit_pricing_product "
                        + "ON product_unit_pricing(product_id)");
        SQLiteSchemaSupport.execute(connection,
                "CREATE TRIGGER IF NOT EXISTS trg_product_unit_pricing_insert_guard "
                        + "BEFORE INSERT ON product_unit_pricing WHEN "
                        + "COALESCE((SELECT unit_pricing_schema_version FROM products WHERE id = NEW.product_id), 0) <> 2 "
                        + "OR COALESCE((SELECT devise FROM products WHERE id = NEW.product_id), '') <> NEW.currency_code "
                        + "BEGIN SELECT RAISE(ABORT, 'Unit Money v2 requires schema v2 and the product currency'); END");
        SQLiteSchemaSupport.execute(connection,
                "CREATE TRIGGER IF NOT EXISTS trg_product_unit_pricing_update_guard "
                        + "BEFORE UPDATE ON product_unit_pricing WHEN "
                        + "COALESCE((SELECT unit_pricing_schema_version FROM products WHERE id = NEW.product_id), 0) <> 2 "
                        + "OR COALESCE((SELECT devise FROM products WHERE id = NEW.product_id), '') <> NEW.currency_code "
                        + "BEGIN SELECT RAISE(ABORT, 'Unit Money v2 requires schema v2 and the product currency'); END");
        SQLiteSchemaSupport.execute(connection,
                "CREATE TRIGGER IF NOT EXISTS trg_product_unit_pricing_no_legacy_downgrade "
                        + "BEFORE UPDATE OF unit_pricing_schema_version ON products "
                        + "WHEN NEW.unit_pricing_schema_version = 1 AND EXISTS "
                        + "(SELECT 1 FROM product_unit_pricing WHERE product_id = OLD.id) "
                        + "BEGIN SELECT RAISE(ABORT, 'Cannot downgrade a product with Money v2 unit prices'); END");
    }
}
