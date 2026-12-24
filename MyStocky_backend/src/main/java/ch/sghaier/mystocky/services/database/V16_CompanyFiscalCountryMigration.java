package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.PreparedStatement;

/**
 * V16 : Ajoute la colonne {@code fiscal_country} sur {@code company_settings} (S20.0 — Fiscal Localization Kernel).
 * Règle de migration stricte :
 * - Si country est renseigné (non-null et non-vide), copier dans fiscal_country.
 * - Si country est absent (null/vide), laisser fiscal_country à NULL (ne pas inventer une juridiction fiscale).
 */
@Component
public class V16_CompanyFiscalCountryMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V16_CompanyFiscalCountryMigration.class);

    @Override
    public int version() {
        return 16;
    }

    @Override
    public String description() {
        return "Add fiscal_country column to company_settings without invented jurisdiction fallback";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "company_settings")) {
            return;
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "company_settings", "fiscal_country")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table company_settings add column fiscal_country varchar(255)");
            log.info("V16: Added column fiscal_country to company_settings");
        }

        // Backfill strict : uniquement depuis country existant non-vide
        // Ne jamais faire de coalesce vers 'TN' si country est null
        try (PreparedStatement ps = connection.prepareStatement(
                "update company_settings set fiscal_country = trim(country) " +
                "where fiscal_country is null and country is not null and trim(country) != ''")) {
            int updated = ps.executeUpdate();
            log.info("V16: Backfilled fiscal_country from existing country for {} company_settings row(s)", updated);
        }
    }
}
