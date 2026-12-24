package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Connection;

/**
 * V19 : Ajoute les colonnes {@code matricule_fiscal}, {@code contact_email}, {@code phone}
 * sur {@code procurement_suppliers} (S21-A — Supplier Backend Foundation).
 */
@Component
public class V19_SupplierExtendedFieldsMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V19_SupplierExtendedFieldsMigration.class);

    @Override
    public int version() { return 19; }

    @Override
    public String description() {
        return "Add matricule_fiscal, contact_email, phone to procurement_suppliers (S21-A)";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "procurement_suppliers")) {
            log.info("V19: procurement_suppliers table does not exist yet — skipping");
            return;
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "procurement_suppliers", "matricule_fiscal")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE procurement_suppliers ADD COLUMN matricule_fiscal VARCHAR(32)");
            log.info("V19: Added column matricule_fiscal to procurement_suppliers");
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "procurement_suppliers", "contact_email")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE procurement_suppliers ADD COLUMN contact_email VARCHAR(255)");
            log.info("V19: Added column contact_email to procurement_suppliers");
        }

        if (!SQLiteSchemaSupport.columnExists(connection, "procurement_suppliers", "phone")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE procurement_suppliers ADD COLUMN phone VARCHAR(50)");
            log.info("V19: Added column phone to procurement_suppliers");
        }
    }
}
