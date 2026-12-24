package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

/**
 * V8 : ajoute la colonne nullable {@code description} sur {@code stock_locations}.
 * Migration additive — ne modifie aucune donnée existante.
 */
@Component
public class V8_LocationDescriptionColumnMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 8;
    }

    @Override
    public String description() {
        return "Add nullable description column to stock_locations";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.columnExists(connection, "stock_locations", "description")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table stock_locations add column description varchar(255)");
        }
    }
}
