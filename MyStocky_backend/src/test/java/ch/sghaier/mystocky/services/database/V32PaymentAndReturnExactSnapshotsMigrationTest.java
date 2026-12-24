package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class V32PaymentAndReturnExactSnapshotsMigrationTest {

    @Test
    void addsExactSnapshotColumnsWithoutBackfillingOrChangingHistoricalAmounts() throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite::memory:");
             Statement statement = connection.createStatement()) {
            statement.execute("CREATE TABLE invoice_payments (montant REAL, cumul_paye REAL)");
            statement.execute("CREATE TABLE invoice_returns (montant_ttc_retour REAL, montant_avoir REAL)");
            statement.execute("CREATE TABLE payment_ledger (amount NUMERIC(19,6))");
            statement.execute("INSERT INTO invoice_payments (montant, cumul_paye) VALUES (123.456, 123.456)");
            statement.execute("INSERT INTO invoice_returns (montant_ttc_retour, montant_avoir) VALUES (12.345, 1.001)");
            statement.execute("INSERT INTO payment_ledger (amount) VALUES (-1.001)");

            V32_PaymentAndReturnExactSnapshotsMigration migration =
                    new V32_PaymentAndReturnExactSnapshotsMigration();
            migration.migrate(connection);
            migration.migrate(connection);

            try (ResultSet payment = statement.executeQuery(
                    "SELECT montant, cumul_paye, montant_exact, cumul_paye_exact FROM invoice_payments")) {
                payment.next();
                assertEquals(123.456, payment.getDouble("montant"), 0.000001);
                assertEquals(123.456, payment.getDouble("cumul_paye"), 0.000001);
                assertNull(payment.getString("montant_exact"));
                assertNull(payment.getString("cumul_paye_exact"));
            }
            try (ResultSet returned = statement.executeQuery(
                    "SELECT montant_ttc_retour, montant_avoir, montant_ttc_retour_exact, montant_avoir_exact "
                            + "FROM invoice_returns")) {
                returned.next();
                assertEquals(12.345, returned.getDouble("montant_ttc_retour"), 0.000001);
                assertEquals(1.001, returned.getDouble("montant_avoir"), 0.000001);
                assertNull(returned.getString("montant_ttc_retour_exact"));
                assertNull(returned.getString("montant_avoir_exact"));
            }
            try (ResultSet ledger = statement.executeQuery("SELECT amount, amount_exact FROM payment_ledger")) {
                ledger.next();
                assertEquals(-1.001, ledger.getDouble("amount"), 0.000001);
                assertNull(ledger.getString("amount_exact"));
            }
        }
    }
}
