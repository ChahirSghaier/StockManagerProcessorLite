package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class V30_MoneyV2ProductPricingConstraintsMigrationTest {
    @TempDir
    Path tempDir;

    @Test
    void guardsReferenceBasesMetadataScaleAndVersionWithoutChangingLegacyRows() throws Exception {
        Path database = tempDir.resolve("money-v2-v30.sqlite");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database)) {
            SQLiteSchemaSupport.execute(connection,
                    "CREATE TABLE products (id TEXT PRIMARY KEY, prix_achat NUMERIC, prix_vente NUMERIC, "
                            + "pricing_schema_version INTEGER NOT NULL DEFAULT 1, "
                            + "prix_achat_minor INTEGER, prix_achat_currency TEXT, prix_achat_scale INTEGER, "
                            + "prix_achat_basis TEXT, prix_achat_scale_policy TEXT, "
                            + "prix_vente_minor INTEGER, prix_vente_currency TEXT, prix_vente_scale INTEGER, "
                            + "prix_vente_basis TEXT, prix_vente_scale_policy TEXT)");
            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO products(id, prix_achat, prix_vente) VALUES ('legacy', 12.345, 20.000)");

            V30_MoneyV2ProductPricingConstraintsMigration migration =
                    new V30_MoneyV2ProductPricingConstraintsMigration();
            migration.migrate(connection);
            migration.migrate(connection);

            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO products(id, pricing_schema_version, prix_achat_minor, prix_achat_currency, "
                            + "prix_achat_scale, prix_achat_basis, prix_achat_scale_policy, "
                            + "prix_vente_minor, prix_vente_currency, prix_vente_scale, prix_vente_basis, "
                            + "prix_vente_scale_policy) VALUES ('v2', 2, 9007199254740993, 'TND', 3, 'HT', "
                            + "'money-scale-v1', 0, 'EUR', 2, 'TTC', 'money-scale-v1')");

            assertInvalid(connection,
                    "INSERT INTO products(id, pricing_schema_version, prix_achat_minor) VALUES ('partial', 2, 0)");
            assertInvalid(connection,
                    "INSERT INTO products(id, pricing_schema_version, prix_achat_minor, prix_achat_currency, "
                            + "prix_achat_scale, prix_achat_basis, prix_achat_scale_policy) VALUES "
                            + "('wrong-basis', 2, 1, 'TND', 3, 'TTC', 'money-scale-v1')");
            assertInvalid(connection,
                    "INSERT INTO products(id, pricing_schema_version, prix_vente_minor, prix_vente_currency, "
                            + "prix_vente_scale, prix_vente_basis, prix_vente_scale_policy) VALUES "
                            + "('wrong-scale', 2, 1, 'TND', 2, 'TTC', 'money-scale-v1')");
            assertInvalid(connection,
                    "INSERT INTO products(id, pricing_schema_version, prix_achat_minor, prix_achat_currency, "
                            + "prix_achat_scale, prix_achat_basis, prix_achat_scale_policy) VALUES "
                            + "('negative', 2, -1, 'TND', 3, 'HT', 'money-scale-v1')");
            assertInvalid(connection,
                    "INSERT INTO products(id, pricing_schema_version, prix_achat_minor, prix_achat_currency, "
                            + "prix_achat_scale, prix_achat_basis, prix_achat_scale_policy) VALUES "
                            + "('unknown-currency', 2, 1, 'ZZZ', 2, 'HT', 'money-scale-v1')");
            assertInvalid(connection,
                    "UPDATE products SET prix_achat_minor = 1 WHERE id = 'legacy'");
            assertInvalid(connection, "UPDATE products SET prix_vente = 21 WHERE id = 'v2'");

            try (Statement statement = connection.createStatement();
                 ResultSet rows = statement.executeQuery("SELECT id, pricing_schema_version, prix_achat, "
                         + "prix_vente, prix_achat_minor FROM products ORDER BY id")) {
                assertTrue(rows.next());
                assertEquals("legacy", rows.getString("id"));
                assertEquals(1, rows.getInt("pricing_schema_version"));
                assertEquals(12.345, rows.getDouble("prix_achat"), 0.0001);
                assertEquals(20.0, rows.getDouble("prix_vente"), 0.0001);
                assertNull(rows.getObject("prix_achat_minor"));

                assertTrue(rows.next());
                assertEquals("v2", rows.getString("id"));
                assertEquals(9007199254740993L, rows.getLong("prix_achat_minor"));
                assertNull(rows.getObject("prix_vente"));
            }
        }
    }

    private void assertInvalid(Connection connection, String sql) {
        assertThrows(SQLException.class, () -> SQLiteSchemaSupport.execute(connection, sql));
    }
}
