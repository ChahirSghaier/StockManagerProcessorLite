package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import javax.sql.DataSource;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SpringMigrationRegistryIntegrationTest {

    @TempDir
    Path tempDir;

    @Test
    void springComponentScanRegistersV1ToV39AndMigratesFreshDatabase() throws Exception {
        Path db = tempDir.resolve("spring-fresh.db");

        try (AnnotationConfigApplicationContext context = springContext(db)) {
            assertEquals(expectedVersions(), registeredVersions(context));
            assertEquals(39, currentVersion(db));
            assertTrue(columnExists(db, "categories", "icon"));
            assertTrue(tableExists(db, "product_unit_pricing"));
            assertTrue(columnExists(db, "invoice_lines", "cost_unit_amount_minor"));

            MigrationRunResult rerun = context.getBean(MigrationRunner.class).migrateIfNeeded();
            assertFalse(rerun.migrationPerformed());
            assertEquals(39, rerun.finalVersion());
        }
    }

    @Test
    void springComponentScanUpgradesV36DatabaseThroughV37V38AndV39() throws Exception {
        Path db = tempDir.resolve("spring-v36.db");
        SQLiteSchemaMigrationRunnerTest.seedVersion36(db);
        insertLegacyCategory(db);

        try (AnnotationConfigApplicationContext context = springContext(db)) {
            assertEquals(expectedVersions(), registeredVersions(context));
            assertEquals(39, currentVersion(db));
            assertTrue(columnExists(db, "products", "unit_pricing_schema_version"));
            assertTrue(tableExists(db, "product_unit_pricing"));
            assertTrue(columnExists(db, "categories", "icon"));
            assertEquals("categorie", categoryIcon(db, "legacy-category"));
            assertTrue(columnExists(db, "invoice_lines", "cost_unit_amount_minor"));

            MigrationRunResult rerun = context.getBean(MigrationRunner.class).migrateIfNeeded();
            assertFalse(rerun.migrationPerformed());
            assertEquals(39, rerun.finalVersion());
        }
    }

    private AnnotationConfigApplicationContext springContext(Path db) {
        AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext();
        context.registerBean(DataSource.class, () -> dataSource(db));
        context.scan(MigrationRunner.class.getPackageName());
        context.refresh();
        return context;
    }

    private List<Integer> registeredVersions(AnnotationConfigApplicationContext context) {
        return context.getBeansOfType(SQLiteSchemaMigration.class).values().stream()
                .map(SQLiteSchemaMigration::version)
                .sorted()
                .toList();
    }

    private List<Integer> expectedVersions() {
        return IntStream.rangeClosed(1, DatabaseVersionService.LATEST_SCHEMA_VERSION)
                .boxed()
                .toList();
    }

    private DataSource dataSource(Path db) {
        DriverManagerDataSource dataSource = new DriverManagerDataSource();
        dataSource.setDriverClassName("org.sqlite.JDBC");
        dataSource.setUrl("jdbc:sqlite:" + db.toAbsolutePath());
        return dataSource;
    }

    private void insertLegacyCategory(Path db) throws Exception {
        try (Connection connection = dataSource(db).getConnection();
             Statement statement = connection.createStatement()) {
            statement.executeUpdate(
                    "INSERT INTO categories(id, name, active) VALUES ('legacy-category', 'Legacy', 1)");
        }
    }

    private int currentVersion(Path db) throws Exception {
        try (Connection connection = dataSource(db).getConnection()) {
            return new DatabaseVersionService().currentVersion(connection);
        }
    }

    private boolean columnExists(Path db, String table, String column) throws Exception {
        try (Connection connection = dataSource(db).getConnection()) {
            return SQLiteSchemaSupport.columnExists(connection, table, column);
        }
    }

    private boolean tableExists(Path db, String table) throws Exception {
        try (Connection connection = dataSource(db).getConnection()) {
            return SQLiteSchemaSupport.tableExists(connection, table);
        }
    }

    private String categoryIcon(Path db, String categoryId) throws Exception {
        try (Connection connection = dataSource(db).getConnection();
             var statement = connection.prepareStatement("SELECT icon FROM categories WHERE id = ?")) {
            statement.setString(1, categoryId);
            try (ResultSet result = statement.executeQuery()) {
                assertTrue(result.next());
                return result.getString("icon");
            }
        }
    }
}
