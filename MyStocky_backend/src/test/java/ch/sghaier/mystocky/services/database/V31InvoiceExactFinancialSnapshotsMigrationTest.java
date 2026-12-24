package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class V31InvoiceExactFinancialSnapshotsMigrationTest {

    @Test
    void addsExactSnapshotColumnsWithoutRewritingHistoricalAmounts() throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite::memory:");
             Statement statement = connection.createStatement()) {
            statement.execute("CREATE TABLE invoices (montant_ht REAL, tva REAL)");
            statement.execute("CREATE TABLE invoice_lines (net_ht DECIMAL(19,4))");
            statement.execute("INSERT INTO invoices (montant_ht, tva) VALUES (123.456, 23.456)");
            statement.execute("INSERT INTO invoice_lines (net_ht) VALUES (123.456)");

            V31_InvoiceExactFinancialSnapshotsMigration migration =
                    new V31_InvoiceExactFinancialSnapshotsMigration();
            migration.migrate(connection);
            migration.migrate(connection);

            try (ResultSet invoice = statement.executeQuery(
                    "SELECT montant_ht, tva, montant_ht_exact, tva_exact FROM invoices")) {
                invoice.next();
                assertEquals(123.456, invoice.getDouble("montant_ht"), 0.000001);
                assertEquals(23.456, invoice.getDouble("tva"), 0.000001);
                assertNull(invoice.getObject("montant_ht_exact"));
                assertNull(invoice.getObject("tva_exact"));
            }

            try (ResultSet line = statement.executeQuery(
                    "SELECT net_ht, net_ht_exact, tax_treatment FROM invoice_lines")) {
                line.next();
                assertEquals(123.456, line.getDouble("net_ht"), 0.000001);
                assertNull(line.getObject("net_ht_exact"));
                assertNull(line.getObject("tax_treatment"));
            }
        }
    }
}
