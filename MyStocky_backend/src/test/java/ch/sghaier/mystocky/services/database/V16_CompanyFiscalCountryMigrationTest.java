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

class V16_CompanyFiscalCountryMigrationTest {

    private Connection connection;
    private V16_CompanyFiscalCountryMigration migration;

    @BeforeEach
    void setUp() throws Exception {
        connection = DriverManager.getConnection("jdbc:sqlite::memory:");
        migration = new V16_CompanyFiscalCountryMigration();

        try (Statement stmt = connection.createStatement()) {
            stmt.execute("create table company_settings (" +
                    "id varchar(255) primary key, " +
                    "company_name varchar(255) not null, " +
                    "country varchar(255)" +
                    ");");
        }
    }

    @AfterEach
    void tearDown() throws Exception {
        if (connection != null && !connection.isClosed()) {
            connection.close();
        }
    }

    @Test
    @DisplayName("V16 copies country to fiscal_country when country is non-null, leaves NULL when country is null")
    void migrateStrictCountryPropagationWithoutInventedJurisdiction() throws Exception {
        try (Statement stmt = connection.createStatement()) {
            // Row 1: country is TN -> should become fiscal_country = 'TN'
            stmt.execute("insert into company_settings (id, company_name, country) values ('c1', 'Boutique TN', 'TN')");
            // Row 2: country is null -> should remain fiscal_country = NULL (never invented!)
            stmt.execute("insert into company_settings (id, company_name, country) values ('c2', 'Boutique Unknown', null)");
            // Row 3: country is empty string -> should remain fiscal_country = NULL
            stmt.execute("insert into company_settings (id, company_name, country) values ('c3', 'Boutique Empty', '   ')");
        }

        migration.migrate(connection);

        // Verify column exists
        assertTrue(SQLiteSchemaSupport.columnExists(connection, "company_settings", "fiscal_country"));

        try (Statement stmt = connection.createStatement();
             ResultSet rs1 = stmt.executeQuery("select fiscal_country from company_settings where id = 'c1'")) {
            assertTrue(rs1.next());
            assertEquals("TN", rs1.getString("fiscal_country"));
        }

        try (Statement stmt = connection.createStatement();
             ResultSet rs2 = stmt.executeQuery("select fiscal_country from company_settings where id = 'c2'")) {
            assertTrue(rs2.next());
            assertNull(rs2.getString("fiscal_country"), "fiscal_country must remain NULL when country was null (never invent TN!)");
        }

        try (Statement stmt = connection.createStatement();
             ResultSet rs3 = stmt.executeQuery("select fiscal_country from company_settings where id = 'c3'")) {
            assertTrue(rs3.next());
            assertNull(rs3.getString("fiscal_country"), "fiscal_country must remain NULL when country was blank");
        }
    }

    @Test
    @DisplayName("V16 is idempotent: running twice does not throw or corrupt data")
    void migrateIdempotent() throws Exception {
        try (Statement stmt = connection.createStatement()) {
            stmt.execute("insert into company_settings (id, company_name, country) values ('c1', 'Boutique TN', 'TN')");
        }

        migration.migrate(connection);
        migration.migrate(connection); // second run

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("select fiscal_country from company_settings where id = 'c1'")) {
            assertTrue(rs.next());
            assertEquals("TN", rs.getString("fiscal_country"));
        }
    }
}
