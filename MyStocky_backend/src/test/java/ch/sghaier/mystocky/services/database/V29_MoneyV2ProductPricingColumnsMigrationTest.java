package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class V29_MoneyV2ProductPricingColumnsMigrationTest {

    @TempDir
    Path tempDir;

    private Connection connection;

    @BeforeEach
    void setUp() throws Exception {
        connection = DriverManager.getConnection("jdbc:sqlite:" + tempDir.resolve("test_v29.db"));
        
        // Création de la table products dans son état V28 (colonnes historiques v1)
        SQLiteSchemaSupport.execute(connection,
                "CREATE TABLE products (" +
                "  id TEXT PRIMARY KEY NOT NULL," +
                "  sku TEXT UNIQUE," +
                "  nom TEXT," +
                "  description TEXT," +
                "  prix_achat NUMERIC(38,2)," +
                "  prix_vente NUMERIC(38,2)," +
                "  taux_tva NUMERIC(38,2)," +
                "  tax_code TEXT," +
                "  devise TEXT," +
                "  attributs TEXT" +
                ")");

        // Insertion d'enregistrements historiques de test
        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, prix_achat, prix_vente, taux_tva, tax_code, devise, attributs) " +
                "VALUES ('prod-1', 'SKU-001', 'Produit 1', 12.345, 20.000, 0.19, 'TVA_19', 'TND', '{\"unitPricing\":{\"vente\":{\"piece\":\"20.000\"}}}')");

        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, prix_achat, prix_vente, taux_tva, tax_code, devise, attributs) " +
                "VALUES ('prod-2', 'SKU-002', 'Produit 2 Gratuit', 0.000, 0.000, 0.00, 'EXO_0', 'TND', NULL)");

        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, prix_achat, prix_vente, taux_tva, tax_code, devise, attributs) " +
                "VALUES ('prod-3', 'SKU-003', 'Produit Sans Vente', 5.500, NULL, 0.19, 'TVA_19', 'TND', NULL)");
    }

    @AfterEach
    void tearDown() throws Exception {
        if (connection != null && !connection.isClosed()) {
            connection.close();
        }
    }

    @Test
    @DisplayName("V29 ajoute l'indicateur pricing_schema_version et les 10 colonnes monétaires v2")
    void v29AddsAllCanonicalColumns() throws Exception {
        V29_MoneyV2ProductPricingColumnsMigration migration = new V29_MoneyV2ProductPricingColumnsMigration();
        assertEquals(29, migration.version());
        assertNotNull(migration.description());

        migration.migrate(connection);

        // Vérification de la présence de toutes les nouvelles colonnes
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "pricing_schema_version"));
        
        // Achat Money v2
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_achat_minor"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_achat_currency"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_achat_scale"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_achat_basis"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_achat_scale_policy"));

        // Vente Money v2
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_vente_minor"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_vente_currency"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_vente_scale"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_vente_basis"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "prix_vente_scale_policy"));
    }

    @Test
    @DisplayName("V29 préserve rigoureusement les données historiques existantes")
    void v29PreservesHistoricalData() throws Exception {
        new V29_MoneyV2ProductPricingColumnsMigration().migrate(connection);

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT id, sku, nom, prix_achat, prix_vente, taux_tva, tax_code, devise, attributs " +
                     "FROM products WHERE id = 'prod-1'")) {
            assertTrue(rs.next());
            assertEquals("SKU-001", rs.getString("sku"));
            assertEquals("Produit 1", rs.getString("nom"));
            assertEquals(12.345, rs.getDouble("prix_achat"), 0.0001);
            assertEquals(20.000, rs.getDouble("prix_vente"), 0.0001);
            assertEquals(0.19, rs.getDouble("taux_tva"), 0.0001);
            assertEquals("TVA_19", rs.getString("tax_code"));
            assertEquals("TND", rs.getString("devise"));
            assertEquals("{\"unitPricing\":{\"vente\":{\"piece\":\"20.000\"}}}", rs.getString("attributs"));
        }
    }

    @Test
    @DisplayName("V29 initialise pricing_schema_version à 1 pour tous les enregistrements historiques")
    void v29SetsPricingSchemaVersionToOneByDefault() throws Exception {
        new V29_MoneyV2ProductPricingColumnsMigration().migrate(connection);

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT id, pricing_schema_version FROM products ORDER BY id")) {
            
            assertTrue(rs.next());
            assertEquals("prod-1", rs.getString("id"));
            assertEquals(1, rs.getInt("pricing_schema_version"));

            assertTrue(rs.next());
            assertEquals("prod-2", rs.getString("id"));
            assertEquals(1, rs.getInt("pricing_schema_version"));

            assertTrue(rs.next());
            assertEquals("prod-3", rs.getString("id"));
            assertEquals(1, rs.getInt("pricing_schema_version"));

            assertFalse(rs.next());
        }
    }

    @Test
    @DisplayName("V29 définit des types SQLite conformes aux spécifications")
    void v29DeclaresCorrectSQLiteColumnTypes() throws Exception {
        new V29_MoneyV2ProductPricingColumnsMigration().migrate(connection);

        Map<String, String> columnTypes = new HashMap<>();
        Map<String, Integer> columnNotNull = new HashMap<>();
        Map<String, String> columnDefaults = new HashMap<>();

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("PRAGMA table_info(products)")) {
            while (rs.next()) {
                String name = rs.getString("name");
                String type = rs.getString("type");
                int notNull = rs.getInt("notnull");
                String dflt = rs.getString("dflt_value");

                columnTypes.put(name, type);
                columnNotNull.put(name, notNull);
                columnDefaults.put(name, dflt);
            }
        }

        // pricing_schema_version : INTEGER NOT NULL DEFAULT 1
        assertEquals("INTEGER", columnTypes.get("pricing_schema_version"));
        assertEquals(1, columnNotNull.get("pricing_schema_version"));
        assertEquals("1", columnDefaults.get("pricing_schema_version"));

        // Achat Money v2
        assertEquals("INTEGER", columnTypes.get("prix_achat_minor"));
        assertEquals("TEXT", columnTypes.get("prix_achat_currency"));
        assertEquals("INTEGER", columnTypes.get("prix_achat_scale"));
        assertEquals("TEXT", columnTypes.get("prix_achat_basis"));
        assertEquals("TEXT", columnTypes.get("prix_achat_scale_policy"));
        assertEquals(0, columnNotNull.get("prix_achat_minor"));

        // Vente Money v2
        assertEquals("INTEGER", columnTypes.get("prix_vente_minor"));
        assertEquals("TEXT", columnTypes.get("prix_vente_currency"));
        assertEquals("INTEGER", columnTypes.get("prix_vente_scale"));
        assertEquals("TEXT", columnTypes.get("prix_vente_basis"));
        assertEquals("TEXT", columnTypes.get("prix_vente_scale_policy"));
        assertEquals(0, columnNotNull.get("prix_vente_minor"));
    }

    @Test
    @DisplayName("V29 est strictement idempotente : la réexécution multiple ne cause aucune modification destructive")
    void v29IsIdempotentOnMultipleRuns() throws Exception {
        V29_MoneyV2ProductPricingColumnsMigration migration = new V29_MoneyV2ProductPricingColumnsMigration();

        // 1ère exécution
        migration.migrate(connection);

        // Insertion d'un produit post-migration
        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, pricing_schema_version, prix_achat_minor, prix_achat_currency, " +
                "prix_achat_scale, prix_achat_basis, prix_achat_scale_policy) " +
                "VALUES ('prod-post', 'SKU-POST', 'Post Mig', 2, 12345, 'TND', 3, 'HT', 'money-scale-v1')");

        // 2ème exécution (doit être un no-op sans altération)
        migration.migrate(connection);

        // 3ème exécution
        migration.migrate(connection);

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT id, pricing_schema_version, prix_achat_minor FROM products WHERE id = 'prod-post'")) {
            assertTrue(rs.next());
            assertEquals(2, rs.getInt("pricing_schema_version"));
            assertEquals(12345, rs.getLong("prix_achat_minor"));
        }
    }

    @Test
    @DisplayName("V29 n'effectue aucun backfill ni conversion automatique des colonnes v2")
    void v29PerformsNoAutomaticBackfillOrConversion() throws Exception {
        new V29_MoneyV2ProductPricingColumnsMigration().migrate(connection);

        // Pour les lignes historiques prod-1, prod-2, prod-3 :
        // toutes les nouvelles colonnes Money v2 DOIVENT être NULL
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT id, prix_achat_minor, prix_achat_currency, prix_achat_scale, " +
                     "prix_achat_basis, prix_achat_scale_policy, prix_vente_minor, prix_vente_currency, " +
                     "prix_vente_scale, prix_vente_basis, prix_vente_scale_policy FROM products")) {
            
            while (rs.next()) {
                String id = rs.getString("id");
                assertNull(rs.getObject("prix_achat_minor"), "prix_achat_minor doit être NULL pour " + id);
                assertNull(rs.getString("prix_achat_currency"), "prix_achat_currency doit être NULL pour " + id);
                assertNull(rs.getObject("prix_achat_scale"), "prix_achat_scale doit être NULL pour " + id);
                assertNull(rs.getString("prix_achat_basis"), "prix_achat_basis doit être NULL pour " + id);
                assertNull(rs.getString("prix_achat_scale_policy"), "prix_achat_scale_policy doit être NULL pour " + id);

                assertNull(rs.getObject("prix_vente_minor"), "prix_vente_minor doit être NULL pour " + id);
                assertNull(rs.getString("prix_vente_currency"), "prix_vente_currency doit être NULL pour " + id);
                assertNull(rs.getObject("prix_vente_scale"), "prix_vente_scale doit être NULL pour " + id);
                assertNull(rs.getString("prix_vente_basis"), "prix_vente_basis doit être NULL pour " + id);
                assertNull(rs.getString("prix_vente_scale_policy"), "prix_vente_scale_policy doit être NULL pour " + id);
            }
        }
    }
}
