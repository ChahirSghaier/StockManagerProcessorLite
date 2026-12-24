package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class V38_CategoryIconMigrationTest {
    @Test
    void addsDefaultIconForExistingAndFutureCategoriesAndIsIdempotent(@TempDir Path directory) throws Exception {
        Path database = directory.resolve("category-icon-v38.sqlite");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            SQLiteSchemaSupport.execute(connection,
                    "CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL)");
            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO categories(id, name) VALUES ('existing', 'Existing')");

            V38_CategoryIconMigration migration = new V38_CategoryIconMigration();
            migration.migrate(connection);
            migration.migrate(connection);

            try (var statement = connection.createStatement();
                 var result = statement.executeQuery("SELECT icon FROM categories WHERE id='existing'")) {
                assertTrue(result.next());
                assertEquals("categorie", result.getString(1));
            }

            SQLiteSchemaSupport.execute(connection,
                    "INSERT INTO categories(id, name) VALUES ('new', 'New')");
            try (var statement = connection.createStatement();
                 var result = statement.executeQuery("SELECT icon FROM categories WHERE id='new'")) {
                assertTrue(result.next());
                assertEquals("categorie", result.getString(1));
            }
        }
    }
}
