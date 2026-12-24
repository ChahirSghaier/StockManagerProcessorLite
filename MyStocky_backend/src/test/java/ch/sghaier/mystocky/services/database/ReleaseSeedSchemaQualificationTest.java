package ch.sghaier.mystocky.services.database;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Release preflight: every supported creation path must converge to the same logical V39 schema. */
class ReleaseSeedSchemaQualificationTest {
    private static final int TARGET_VERSION = 39;

    @TempDir
    Path directory;

    @Test
    void packagedSeedFreshDatabaseAndV36UpgradeConvergeToV39() throws Exception {
        Path packagedSeed = Path.of("..", "MyStocky", "resources", "smplite.db")
                .toAbsolutePath().normalize();
        assertTrue(Files.isRegularFile(packagedSeed), "packaged SQLite seed must exist: " + packagedSeed);

        Path migratedPackagedSeed = directory.resolve("packaged-seed-v3.db");
        Files.copy(packagedSeed, migratedPackagedSeed);
        int packagedSeedVersion = currentVersion(migratedPackagedSeed);
        Map<String, Long> packagedSeedCounts = businessTableCounts(migratedPackagedSeed);
        assertTrue(packagedSeedVersion == 0 || packagedSeedVersion == 3 || packagedSeedVersion == TARGET_VERSION,
                "the packaged seed must be bootstrap V0, V3, or final V39, got " + packagedSeedVersion);
        migrate(migratedPackagedSeed);
        Map<String, Long> migratedPackagedSeedCounts = businessTableCounts(migratedPackagedSeed);
        packagedSeedCounts.forEach((table, count) -> assertEquals(count, migratedPackagedSeedCounts.get(table),
                "migrating a packaged seed must preserve existing rows in " + table));

        Path generatedV0Bootstrap = directory.resolve("generated-schema-v0.db");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + generatedV0Bootstrap.toAbsolutePath())) {
            ScriptUtils.executeSqlScript(connection,
                    new EncodedResource(new ClassPathResource("schema.sql"), StandardCharsets.UTF_8));
        }
        migrate(generatedV0Bootstrap);

        Path freshDatabase = directory.resolve("fresh-empty.db");
        migrate(freshDatabase);

        Path version12Database = directory.resolve("upgrade-v12.db");
        seedVersion(version12Database, 12);
        migrate(version12Database);

        Path version36Database = directory.resolve("upgrade-v36.db");
        SQLiteSchemaMigrationRunnerTest.seedVersion36(version36Database);
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + version36Database.toAbsolutePath())) {
            SQLiteSchemaSupport.execute(connection, "INSERT INTO agent_daily_sessions "
                    + "(id, agent_id, payment_count, return_count, sales_invoice_count, session_date, "
                    + "stock_transfer_count, status, refund_count, total_refund_amount) "
                    + "VALUES ('release-qualification-session', 'synthetic-agent', 4, 1, 3, "
                    + "'2026-12-15', 2, 'CLOSED', 2, 12.5)");
        }
        migrate(version36Database);

        SchemaSnapshot expected = snapshot(migratedPackagedSeed);
        assertConverges(expected, snapshot(generatedV0Bootstrap), "schema.sql seed must converge via V1–V39");
        assertConverges(expected, snapshot(freshDatabase), "an empty database must converge via V1–V39");
        assertConverges(expected, snapshot(version12Database), "a V12 database must converge via V13–V39");
        assertConverges(expected, snapshot(version36Database), "a V36 database must converge via V37–V39");
        assertEquals(2, scalarLong(version36Database,
                "SELECT refund_count FROM agent_daily_sessions WHERE id='release-qualification-session'"));
        assertEquals("12.5", scalar(version36Database,
                "SELECT CAST(total_refund_amount AS TEXT) FROM agent_daily_sessions "
                        + "WHERE id='release-qualification-session'"));
        for (Path database : List.of(migratedPackagedSeed, generatedV0Bootstrap, freshDatabase,
                version12Database, version36Database)) {
            assertIntegrity(database);
        }
    }

    private void seedVersion(Path database, int targetVersion) throws Exception {
        DatabaseVersionService versionService = new DatabaseVersionService();
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            for (SQLiteSchemaMigration migration : SQLiteSchemaMigrationRunnerTest.migrationCatalog()) {
                if (migration.version() > targetVersion) break;
                boolean originalAutoCommit = connection.getAutoCommit();
                try {
                    connection.setAutoCommit(false);
                    migration.migrate(connection);
                    versionService.markApplied(connection, migration.version());
                    connection.commit();
                } catch (Exception exception) {
                    connection.rollback();
                    throw exception;
                } finally {
                    connection.setAutoCommit(originalAutoCommit);
                }
            }
        }
    }

    private void migrate(Path database) {
        try (AnnotationConfigApplicationContext context = springContext(database)) {
            MigrationRunResult result = context.getBean(MigrationRunner.class).migrateIfNeeded();
            assertEquals(TARGET_VERSION, result.finalVersion());
        }
    }

    private AnnotationConfigApplicationContext springContext(Path database) {
        AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext();
        context.registerBean(DataSource.class, () -> dataSource(database));
        context.scan(MigrationRunner.class.getPackageName());
        context.refresh();
        return context;
    }

    private DataSource dataSource(Path database) {
        DriverManagerDataSource dataSource = new DriverManagerDataSource();
        dataSource.setDriverClassName("org.sqlite.JDBC");
        dataSource.setUrl("jdbc:sqlite:" + database.toAbsolutePath());
        return dataSource;
    }

    private int currentVersion(Path database) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             var statement = connection.createStatement();
             var result = statement.executeQuery("SELECT COALESCE(MAX(version), 0) FROM database_version")) {
            return result.next() ? result.getInt(1) : 0;
        }
    }

    private Map<String, Long> businessTableCounts(Path database) throws SQLException {
        Map<String, Long> counts = new LinkedHashMap<>();
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            for (String table : List.of("categories", "products", "product_units", "users", "stock_locations",
                    "stock_balances", "stock_movements", "procurement_suppliers", "purchase_orders",
                    "invoices", "invoice_lines", "invoice_payments", "payment_ledger")) {
                boolean exists;
                try (var statement = connection.prepareStatement(
                        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")) {
                    statement.setString(1, table);
                    try (var result = statement.executeQuery()) {
                        exists = result.next();
                    }
                }
                if (exists) counts.put(table, scalarLong(database, "SELECT COUNT(*) FROM \"" + quote(table) + "\""));
            }
        }
        return counts;
    }

    private SchemaSnapshot snapshot(Path database) throws SQLException {
        List<String> tables = new ArrayList<>();
        List<String> columns = new ArrayList<>();
        List<String> indexes = new ArrayList<>();
        List<String> triggers = new ArrayList<>();
        List<String> foreignKeys = new ArrayList<>();
        List<String> checks = new ArrayList<>();

        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             var statement = connection.createStatement();
             var result = statement.executeQuery("SELECT type, name, tbl_name, sql FROM sqlite_master "
                     + "WHERE type IN ('table', 'trigger') AND name NOT LIKE 'sqlite_%' ORDER BY type, name")) {
            while (result.next()) {
                String type = result.getString("type");
                String name = result.getString("name");
                String sql = result.getString("sql");
                if ("table".equals(type)) {
                    tables.add(name);
                    checks.addAll(extractChecks(name, sql));
                } else {
                    triggers.add(name + "|" + normalizeSql(sql));
                }
            }

            for (String table : tables) {
                try (var tableStatement = connection.createStatement();
                     var tableResult = tableStatement.executeQuery("PRAGMA table_info(\"" + quote(table) + "\")")) {
                    while (tableResult.next()) {
                        columns.add(table + "|" + tableResult.getString("name") + "|"
                                + normalizeSql(tableResult.getString("type")) + "|"
                                + tableResult.getInt("notnull") + "|"
                                + normalizeSql(String.valueOf(tableResult.getString("dflt_value"))) + "|"
                                + tableResult.getInt("pk"));
                    }
                }

                try (var indexStatement = connection.createStatement();
                     var indexResult = indexStatement.executeQuery("PRAGMA index_list(\"" + quote(table) + "\")")) {
                    while (indexResult.next()) {
                        String indexName = indexResult.getString("name");
                        List<String> indexColumns = new ArrayList<>();
                        try (var infoStatement = connection.createStatement();
                             var infoResult = infoStatement.executeQuery("PRAGMA index_info(\""
                                     + quote(indexName) + "\")")) {
                            while (infoResult.next()) indexColumns.add(infoResult.getString("name"));
                        }
                        String name = indexName.startsWith("sqlite_autoindex_")
                                ? indexResult.getString("origin") : indexName;
                        indexes.add(table + "|" + name + "|" + indexResult.getInt("unique") + "|"
                                + indexResult.getInt("partial") + "|" + String.join(",", indexColumns));
                    }
                }

                try (var fkStatement = connection.createStatement();
                     var fkResult = fkStatement.executeQuery("PRAGMA foreign_key_list(\"" + quote(table) + "\")")) {
                    while (fkResult.next()) {
                        foreignKeys.add(table + "|" + fkResult.getString("table") + "|"
                                + fkResult.getString("from") + "|" + fkResult.getString("to") + "|"
                                + fkResult.getString("on_update") + "|" + fkResult.getString("on_delete") + "|"
                                + fkResult.getString("match"));
                    }
                }
            }
        }

        tables.sort(String::compareTo);
        columns.sort(String::compareTo);
        indexes.sort(String::compareTo);
        triggers.sort(String::compareTo);
        foreignKeys.sort(String::compareTo);
        checks.sort(String::compareTo);
        return new SchemaSnapshot(tables, columns, indexes, triggers, foreignKeys, checks);
    }

    private List<String> extractChecks(String table, String sql) {
        List<String> result = new ArrayList<>();
        if (sql == null) return result;
        String lower = sql.toLowerCase();
        int cursor = 0;
        while ((cursor = lower.indexOf("check", cursor)) >= 0) {
            int opening = lower.indexOf('(', cursor + 5);
            if (opening < 0) break;
            int depth = 0;
            boolean inString = false;
            for (int i = opening; i < sql.length(); i++) {
                char current = sql.charAt(i);
                if (current == '\'') {
                    if (inString && i + 1 < sql.length() && sql.charAt(i + 1) == '\'') {
                        i++;
                        continue;
                    }
                    inString = !inString;
                } else if (!inString && current == '(') {
                    depth++;
                } else if (!inString && current == ')' && --depth == 0) {
                    result.add(table + "|" + normalizeSql(sql.substring(cursor, i + 1)));
                    cursor = i + 1;
                    break;
                }
            }
            if (cursor <= opening) break;
        }
        return result;
    }

    private String normalizeSql(String sql) {
        return sql == null ? "<null>" : sql.trim().toLowerCase().replaceAll("\\s+", " ");
    }

    private void assertConverges(SchemaSnapshot expected, SchemaSnapshot actual, String message) {
        assertListConverges(expected.tables(), actual.tables(), message + " (tables)");
        assertListConverges(expected.columns(), actual.columns(), message + " (columns)");
        assertListConverges(expected.indexes(), actual.indexes(), message + " (indexes)");
        assertListConverges(expected.triggers(), actual.triggers(), message + " (triggers)");
        assertListConverges(expected.foreignKeys(), actual.foreignKeys(), message + " (foreign keys)");
        assertListConverges(expected.checks(), actual.checks(), message + " (checks)");
    }

    private void assertListConverges(List<String> expected, List<String> actual, String message) {
        if (expected.equals(actual)) return;
        List<String> missing = new ArrayList<>(expected);
        missing.removeAll(actual);
        List<String> unexpected = new ArrayList<>(actual);
        unexpected.removeAll(expected);
        throw new AssertionError(message + ": missing=" + firstItems(missing) + ", unexpected=" + firstItems(unexpected));
    }

    private List<String> firstItems(List<String> values) {
        return values.subList(0, Math.min(values.size(), 12));
    }

    private String quote(String identifier) {
        return identifier.replace("\"", "\"\"");
    }

    private long scalarLong(Path database, String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             var statement = connection.createStatement();
             var result = statement.executeQuery(sql)) {
            if (!result.next()) throw new AssertionError("Query returned no row: " + sql);
            return result.getLong(1);
        }
    }

    private String scalar(Path database, String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             var statement = connection.createStatement();
             var result = statement.executeQuery(sql)) {
            if (!result.next()) throw new AssertionError("Query returned no row: " + sql);
            return result.getString(1);
        }
    }

    private void assertIntegrity(Path database) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             var statement = connection.createStatement();
             var integrity = statement.executeQuery("PRAGMA integrity_check")) {
            assertTrue(integrity.next());
            assertEquals("ok", integrity.getString(1));
        }
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             var statement = connection.createStatement();
             var violations = statement.executeQuery("PRAGMA foreign_key_check")) {
            assertTrue(!violations.next(), "foreign key violation in " + database);
        }
    }

    private record SchemaSnapshot(
            List<String> tables,
            List<String> columns,
            List<String> indexes,
            List<String> triggers,
            List<String> foreignKeys,
            List<String> checks
    ) {}
}
