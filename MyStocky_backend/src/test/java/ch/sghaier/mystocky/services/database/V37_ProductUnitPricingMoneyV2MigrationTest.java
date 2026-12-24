package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.*;

class V37_ProductUnitPricingMoneyV2MigrationTest {
    @Test
    void addsVersionedUnitPriceStoreWithoutChangingLegacyProducts(@TempDir Path directory) throws Exception {
        Path database = directory.resolve("unit-pricing-v37.sqlite");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            SQLiteSchemaSupport.execute(connection,
                    "CREATE TABLE products (id TEXT PRIMARY KEY, devise TEXT, attributs TEXT)");
            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO products(id, devise, attributs) VALUES ('legacy-1', 'TND', '{\"unitPricing\":{\"achat\":{\"carton\":4}}}')");

            V37_ProductUnitPricingMoneyV2Migration migration = new V37_ProductUnitPricingMoneyV2Migration();
            migration.migrate(connection);
            migration.migrate(connection);

            try (var statement = connection.createStatement();
                 var result = statement.executeQuery("SELECT unit_pricing_schema_version, attributs FROM products WHERE id='legacy-1'")) {
                assertTrue(result.next());
                assertEquals(1, result.getInt(1));
                assertEquals("{\"unitPricing\":{\"achat\":{\"carton\":4}}}", result.getString(2));
            }

            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO products(id, devise, attributs, unit_pricing_schema_version) "
                            + "VALUES ('v2-1', 'TND', '{}', 2)");
            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO product_unit_pricing(id, product_id, unit_code, price_kind, amount_minor, "
                            + "currency_code, currency_scale, price_basis, scale_policy_version) "
                            + "VALUES ('u1', 'v2-1', 'carton', 'SALE', 10001, 'TND', 3, 'TTC', 'money-scale-v1')");
            assertEquals("integer", scalarString(connection,
                    "SELECT typeof(amount_minor) FROM product_unit_pricing WHERE id='u1'"));
            assertThrows(SQLException.class, () -> SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO product_unit_pricing(id, product_id, unit_code, price_kind, amount_minor, "
                            + "currency_code, currency_scale, price_basis, scale_policy_version) "
                            + "VALUES ('u2', 'v2-1', 'box', 'PURCHASE', 10.5, 'TND', 3, 'HT', 'money-scale-v1')"));
            assertThrows(SQLException.class, () -> SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO product_unit_pricing(id, product_id, unit_code, price_kind, amount_minor, "
                            + "currency_code, currency_scale, price_basis, scale_policy_version) "
                            + "VALUES ('u3', 'v2-1', 'bag', 'PURCHASE', 1000, 'EUR', 3, 'HT', 'money-scale-v1')"));
            assertThrows(SQLException.class, () -> SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO product_unit_pricing(id, product_id, unit_code, price_kind, amount_minor, "
                            + "currency_code, currency_scale, price_basis, scale_policy_version) "
                            + "VALUES ('u4', 'legacy-1', 'case', 'PURCHASE', 1000, 'TND', 3, 'HT', 'money-scale-v1')"));
            assertThrows(SQLException.class, () -> SQLiteSchemaSupport.execute(connection,
                    "UPDATE products SET unit_pricing_schema_version=1 WHERE id='v2-1'"));
            assertEquals("integer", scalarString(connection,
                    "SELECT typeof(amount_minor) FROM product_unit_pricing WHERE id='u1'"));
        }
    }

    private String scalarString(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement(); var result = statement.executeQuery(sql)) {
            assertTrue(result.next());
            return result.getString(1);
        }
    }
}
