package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.*;

class V17_InvoiceMultiTaxPersistenceMigrationTest {

    private Connection connection;
    private V17_InvoiceMultiTaxPersistenceMigration migration;

    @BeforeEach
    void setUp() throws Exception {
        connection = DriverManager.getConnection("jdbc:sqlite::memory:");
        migration = new V17_InvoiceMultiTaxPersistenceMigration();

        try (Statement stmt = connection.createStatement()) {
            stmt.execute("create table invoices (" +
                    "id varchar(255) primary key, " +
                    "type varchar(32) not null, " +
                    "nature varchar(32) not null, " +
                    "statut varchar(32), " +
                    "taux_tva real" +
                    ")");
            stmt.execute("create table invoice_lines (" +
                    "id integer primary key autoincrement, " +
                    "invoice_id varchar(255) not null, " +
                    "tva_applicable integer, " +
                    "taux_tva real, " +
                    "prix_ttc_saisi integer, " +
                    "net_ht real, " +
                    "vat_amount real, " +
                    "foreign key (invoice_id) references invoices(id)" +
                    ")");
        }
    }

    @AfterEach
    void tearDown() throws Exception {
        if (connection != null && !connection.isClosed()) {
            connection.close();
        }
    }

    @Test
    @DisplayName("V17 creates all required schema objects")
    void migrateCreatesSchema() throws Exception {
        migration.migrate(connection);

        assertTrue(SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "tax_code"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "tax_name"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "tax_rate"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "tax_included_in_price"));
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "invoices", "tax_summary_json"));
        assertTrue(SQLiteSchemaSupport.tableExists(connection, "invoice_tax_summary"));
        assertTrue(SQLiteSchemaSupport.indexExists(connection, "idx_invoice_tax_summary_invoice_id"));
    }

    @Test
    @DisplayName("V17 backfills tax_code from taux_tva with explicit mapping")
    void migrateBackfillsTaxCodeFromTauxTva() throws Exception {
        try (Statement stmt = connection.createStatement()) {
            stmt.execute("insert into invoices (id, type, nature) values ('INV-001', 'VENTE', 'AUTRE')");
            // TVA 19%
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 1, 0.19, 0, 100.0, 19.0)");
            // TVA 13%
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 1, 0.13, 0, 50.0, 6.5)");
            // Exonéré
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 0, 0.0, 0, 30.0, 0.0)");
        }

        migration.migrate(connection);

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select tax_code, tax_name, tax_rate from invoice_lines order by id")) {
            assertTrue(rs.next());
            assertEquals("TVA_19", rs.getString("tax_code"));
            assertEquals("TVA Normale 19%", rs.getString("tax_name"));
            assertEquals("0.190", rs.getString("tax_rate"));

            assertTrue(rs.next());
            assertEquals("TVA_13", rs.getString("tax_code"));
            assertEquals("TVA Réduite 13%", rs.getString("tax_name"));
            assertEquals("0.130", rs.getString("tax_rate"));

            assertTrue(rs.next());
            assertEquals("EXO_0", rs.getString("tax_code"));
            assertEquals("Exonéré 0%", rs.getString("tax_name"));
            assertEquals("0.000", rs.getString("tax_rate"));
        }
    }

    @Test
    @DisplayName("V17 builds tax_summary_json via Java, not SQL JSON1")
    void migrateBuildsJsonSnapshot() throws Exception {
        try (Statement stmt = connection.createStatement()) {
            stmt.execute("insert into invoices (id, type, nature) values ('INV-001', 'VENTE', 'AUTRE')");
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 1, 0.19, 0, 100.0, 19.0)");
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 1, 0.19, 0, 50.0, 9.5)");
        }

        migration.migrate(connection);

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select tax_summary_json from invoices where id = 'INV-001'")) {
            assertTrue(rs.next());
            String json = rs.getString("tax_summary_json");
            assertNotNull(json);
            assertTrue(json.contains("TVA_19"));
            assertTrue(json.contains("0.190"));
            assertTrue(json.contains("150"));  // taxableBase = 100+50
            assertTrue(json.contains("28.5")); // taxAmount = 19+9.5
        }
    }

    @Test
    @DisplayName("V17 populates invoice_tax_summary with UNIQUE constraint per invoice+taxCode")
    void migratePopulatesAnalyticalProjection() throws Exception {
        try (Statement stmt = connection.createStatement()) {
            stmt.execute("insert into invoices (id, type, nature) values ('INV-001', 'VENTE', 'AUTRE')");
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 1, 0.19, 0, 100.0, 19.0)");
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 1, 0.19, 0, 50.0, 9.5)");
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 0, 0.0, 0, 30.0, 0.0)");
        }

        migration.migrate(connection);

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(
                     "select tax_code, tax_name, tax_rate, taxable_base, tax_amount, line_count " +
                     "from invoice_tax_summary where invoice_id = 'INV-001' order by tax_code")) {
            // EXO_0 first (alphabetical)
            assertTrue(rs.next());
            assertEquals("EXO_0", rs.getString("tax_code"));
            assertEquals("Exonéré 0%", rs.getString("tax_name"));
            assertEquals("1", rs.getString("line_count"));

            // TVA_19 second
            assertTrue(rs.next());
            assertEquals("TVA_19", rs.getString("tax_code"));
            assertEquals("2", rs.getString("line_count"));
        }
    }

    @Test
    @DisplayName("V17 is idempotent: running twice does not throw or corrupt data")
    void migrateIdempotent() throws Exception {
        try (Statement stmt = connection.createStatement()) {
            stmt.execute("insert into invoices (id, type, nature) values ('INV-001', 'VENTE', 'AUTRE')");
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-001', 1, 0.19, 0, 100.0, 19.0)");
        }

        migration.migrate(connection);
        migration.migrate(connection);

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select count(*) from invoice_tax_summary")) {
            assertTrue(rs.next());
            assertEquals(1, rs.getInt(1), "UNIQUE constraint should prevent duplicate summary rows");
        }
    }

    @Test
    @DisplayName("V17 handles TVA 0.07 mapping correctly")
    void migrateMapsTva07() throws Exception {
        try (Statement stmt = connection.createStatement()) {
            stmt.execute("insert into invoices (id, type, nature) values ('INV-002', 'VENTE', 'AUTRE')");
            stmt.execute("insert into invoice_lines (invoice_id, tva_applicable, taux_tva, prix_ttc_saisi, net_ht, vat_amount) " +
                    "values ('INV-002', 1, 0.07, 0, 200.0, 14.0)");
        }

        migration.migrate(connection);

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select tax_code, tax_name, tax_rate from invoice_lines where invoice_id = 'INV-002'")) {
            assertTrue(rs.next());
            assertEquals("TVA_7", rs.getString("tax_code"));
            assertEquals("TVA Réduite 7%", rs.getString("tax_name"));
            assertEquals("0.070", rs.getString("tax_rate"));
        }
    }

    @Test
    @DisplayName("V17 skips when no invoices table exists")
    void migrateSkipsWhenNoInvoicesTable() throws Exception {
        connection.close();
        connection = DriverManager.getConnection("jdbc:sqlite::memory:");
        // No tables created — migration should skip gracefully
        migration.migrate(connection);
    }
}
