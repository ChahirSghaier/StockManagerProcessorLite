package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import org.springframework.stereotype.Component;

/** Persists the category icon code without changing existing category data. */
@Component
public class V38_CategoryIconMigration implements SQLiteSchemaMigration {
    @Override
    public int version() {
        return 38;
    }

    @Override
    public String description() {
        return "Add a persisted icon code to product categories";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (SQLiteSchemaSupport.tableExists(connection, "categories")
                && !SQLiteSchemaSupport.columnExists(connection, "categories", "icon")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE categories ADD COLUMN icon VARCHAR(64) NOT NULL DEFAULT 'categorie'");
        }
    }
}
