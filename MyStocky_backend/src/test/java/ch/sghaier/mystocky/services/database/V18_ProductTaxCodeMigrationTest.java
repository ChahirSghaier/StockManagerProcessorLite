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

import static org.junit.jupiter.api.Assertions.*;

class V18_ProductTaxCodeMigrationTest {

    @TempDir
    Path tempDir;

    private Connection connection;

    @BeforeEach
    void setUp() throws Exception {
        connection = DriverManager.getConnection("jdbc:sqlite:" + tempDir.resolve("test.db"));
        SQLiteSchemaSupport.execute(connection,
                "CREATE TABLE products (" +
                "  id TEXT PRIMARY KEY," +
                "  sku TEXT," +
                "  nom TEXT," +
                "  taux_tva REAL" +
                ")");
        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, taux_tva) VALUES ('p1', 'SKU-001', 'Produit TVA 19%', 0.19)");
        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, taux_tva) VALUES ('p2', 'SKU-002', 'Produit TVA 13%', 0.13)");
        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, taux_tva) VALUES ('p3', 'SKU-003', 'Produit TVA 7%', 0.07)");
        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, taux_tva) VALUES ('p4', 'SKU-004', 'Produit Exonéré', 0.0)");
        SQLiteSchemaSupport.execute(connection,
                "INSERT INTO products (id, sku, nom, taux_tva) VALUES ('p5', 'SKU-005', 'Produit sans taux', NULL)");
    }

    @AfterEach
    void tearDown() throws Exception {
        if (connection != null && !connection.isClosed()) {
            connection.close();
        }
    }

    @Test
    @DisplayName("V18 adds tax_code column to products")
    void migrateAddsTaxCodeColumn() throws Exception {
        new V18_ProductTaxCodeMigration().migrate(connection);
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "tax_code"));
    }

    @Test
    @DisplayName("V18 backfills TVA_19 for taux_tva = 0.19")
    void migrateBackfillsTva19() throws Exception {
        new V18_ProductTaxCodeMigration().migrate(connection);
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT tax_code FROM products WHERE id = 'p1'")) {
            assertTrue(rs.next());
            assertEquals("TVA_19", rs.getString("tax_code"));
        }
    }

    @Test
    @DisplayName("V18 backfills TVA_13 for taux_tva = 0.13")
    void migrateBackfillsTva13() throws Exception {
        new V18_ProductTaxCodeMigration().migrate(connection);
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT tax_code FROM products WHERE id = 'p2'")) {
            assertTrue(rs.next());
            assertEquals("TVA_13", rs.getString("tax_code"));
        }
    }

    @Test
    @DisplayName("V18 backfills TVA_7 for taux_tva = 0.07")
    void migrateBackfillsTva7() throws Exception {
        new V18_ProductTaxCodeMigration().migrate(connection);
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT tax_code FROM products WHERE id = 'p3'")) {
            assertTrue(rs.next());
            assertEquals("TVA_7", rs.getString("tax_code"));
        }
    }

    @Test
    @DisplayName("V18 backfills EXO_0 for taux_tva = 0.0")
    void migrateBackfillsExo0() throws Exception {
        new V18_ProductTaxCodeMigration().migrate(connection);
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT tax_code FROM products WHERE id = 'p4'")) {
            assertTrue(rs.next());
            assertEquals("EXO_0", rs.getString("tax_code"));
        }
    }

    @Test
    @DisplayName("V18 leaves tax_code NULL when taux_tva is NULL (never invent)")
    void migrateLeavesNullWhenTauxIsNull() throws Exception {
        new V18_ProductTaxCodeMigration().migrate(connection);
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT tax_code FROM products WHERE id = 'p5'")) {
            assertTrue(rs.next());
            assertNull(rs.getString("tax_code"));
        }
    }

    @Test
    @DisplayName("V18 migration is idempotent")
    void migrateIsIdempotent() throws Exception {
        V18_ProductTaxCodeMigration migration = new V18_ProductTaxCodeMigration();
        migration.migrate(connection);
        migration.migrate(connection);
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "products", "tax_code"));
    }
}
