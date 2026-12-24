package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.UUID;

@Component
public class V12_LocationCompositionContractMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 12;
    }

    @Override
    public String description() {
        return "Normalize Location Composition Contract: assign orphan RAYONs to MAGASIN";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "stock_locations")) {
            return;
        }

        try (Statement stmt = connection.createStatement()) {
            // Ensure MAGASIN exists
            String magasinId = null;
            try (ResultSet rs = stmt.executeQuery("SELECT id FROM stock_locations WHERE code = 'MAGASIN' LIMIT 1")) {
                if (rs.next()) {
                    magasinId = rs.getString("id");
                }
            }

            if (magasinId == null) {
                // Do we even have orphans?
                boolean hasOrphans = false;
                try (ResultSet rs = stmt.executeQuery("SELECT count(*) AS cnt FROM stock_locations WHERE parent_id IS NULL AND code NOT IN ('MAGASIN', 'DOMICILE') AND (kind IN ('DEPARTMENT', 'STORAGE_AREA') OR type = 'CUSTOM')")) {
                    if (rs.next() && rs.getInt("cnt") > 0) {
                        hasOrphans = true;
                    }
                }
                
                if (hasOrphans) {
                    magasinId = UUID.randomUUID().toString();
                    String insertMagasin = "INSERT INTO stock_locations (id, code, label, type, kind, active, display_order, created_at, updated_at) " +
                            "VALUES ('" + magasinId + "', 'MAGASIN', 'Magasin', 'STORE', 'ROOT', 1, 100, datetime('now'), datetime('now'))";
                    stmt.executeUpdate(insertMagasin);
                }
            }
            
            // Normalize DOMICILE
            stmt.executeUpdate("UPDATE stock_locations SET type = 'HOME', kind = 'ROOT', parent_id = NULL, active = 1 WHERE code = 'DOMICILE'");
            // Normalize MAGASIN
            stmt.executeUpdate("UPDATE stock_locations SET type = 'STORE', kind = 'ROOT', parent_id = NULL, active = 1 WHERE code = 'MAGASIN'");

            // Migrate orphans
            if (magasinId != null) {
                String updateOrphans = "UPDATE stock_locations " +
                        "SET parent_id = '" + magasinId + "', " +
                        "    kind = CASE WHEN kind IS NULL OR kind = 'ROOT' THEN 'DEPARTMENT' ELSE kind END, " +
                        "    type = 'CUSTOM' " +
                        "WHERE parent_id IS NULL AND code NOT IN ('MAGASIN', 'DOMICILE') " +
                        "AND (kind IN ('DEPARTMENT', 'STORAGE_AREA', 'ROOT') OR type = 'CUSTOM' OR kind IS NULL)";
                stmt.executeUpdate(updateOrphans);
            }
        }
    }
}
