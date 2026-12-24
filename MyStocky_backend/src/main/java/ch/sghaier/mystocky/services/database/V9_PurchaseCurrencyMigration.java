package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;

/**
 * V9 : ajoute la colonne {@code currency} sur {@code purchase_orders} (S11.4 — snapshot financier des lignes d'achat,
 * D9 : attribut d'en-tête uniquement).
 * Additive ; backfill depuis la devise de la compagnie (défaut TND).
 */
@Component
public class V9_PurchaseCurrencyMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 9;
    }

    @Override
    public String description() {
        return "Add currency column to purchase_orders";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "purchase_orders")) {
            return;
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "purchase_orders", "currency")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table purchase_orders add column currency varchar(3)");
        }
        String defaultCurrency = resolveCompanyCurrency(connection);
        try (PreparedStatement ps = connection.prepareStatement(
                "update purchase_orders set currency = ? where currency is null or currency = ''")) {
            ps.setString(1, defaultCurrency);
            ps.executeUpdate();
        }
    }

    private String resolveCompanyCurrency(Connection connection) throws SQLException {
        if (!SQLiteSchemaSupport.tableExists(connection, "company_settings")) {
            return "TND";
        }
        try (PreparedStatement ps = connection.prepareStatement(
                "select currency from company_settings where currency is not null and trim(currency) != '' limit 1");
             ResultSet rs = ps.executeQuery()) {
            if (rs.next()) {
                String currency = rs.getString(1).trim().toUpperCase();
                if (currency.length() > 3) {
                    currency = currency.substring(0, 3);
                }
                if (!currency.isEmpty()) {
                    return currency;
                }
            }
        }
        return "TND";
    }
}
