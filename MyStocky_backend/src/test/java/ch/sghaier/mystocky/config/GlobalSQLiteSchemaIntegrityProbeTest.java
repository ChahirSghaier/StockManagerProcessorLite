package ch.sghaier.mystocky.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import jakarta.persistence.EntityManagerFactory;
import jakarta.persistence.metamodel.EntityType;
import javax.sql.DataSource;
import java.lang.reflect.Field;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

@SpringBootTest(classes = GlobalSQLiteSchemaIntegrityProbeTest.TestConfig.class)
@ActiveProfiles("jpa")
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:sqlite:file:global_schema_probe?mode=memory&cache=shared",
    "spring.datasource.driver-class-name=org.sqlite.JDBC",
    "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.sql.init.mode=never"
})
public class GlobalSQLiteSchemaIntegrityProbeTest {

    @SpringBootConfiguration
    @EnableAutoConfiguration
    @org.springframework.context.annotation.Import({
        ch.sghaier.mystocky.config.JpaConfig.class
    })
    static class TestConfig { }

    @Autowired
    private DataSource dataSource;

    @Autowired
    private EntityManagerFactory emf;

    static class ExpectedFk {
        String table;
        String fromColumn;
        String referencedTable;
        String toColumn;
        boolean onDeleteCascadeExpected;
        boolean nullableExpected;
        boolean uniqueExpected;

        ExpectedFk(String table, String fromColumn, String referencedTable, String toColumn,
                               boolean onDeleteCascadeExpected, boolean nullableExpected, boolean uniqueExpected) {
                        this.table = table;
                        this.fromColumn = fromColumn;
                        this.referencedTable = referencedTable;
                        this.toColumn = toColumn;
                        this.onDeleteCascadeExpected = onDeleteCascadeExpected;
                        this.nullableExpected = nullableExpected;
                        this.uniqueExpected = uniqueExpected;
        }

        String key() {
                        return table + "::" + fromColumn + "->" + referencedTable + ":" + toColumn;
        }
    }

    static class ActualFk {
        String table;
        String fromColumn;
        String referencedTable;
        String toColumn;
        String onDelete;
        String onUpdate;

        ActualFk(String table, String fromColumn, String referencedTable, String toColumn, String onDelete, String onUpdate) {
                        this.table = table;
                        this.fromColumn = fromColumn;
                        this.referencedTable = referencedTable;
                        this.toColumn = toColumn;
                        this.onDelete = onDelete;
                        this.onUpdate = onUpdate;
        }

        String key() { return table + "::" + fromColumn + "->" + referencedTable + ":" + toColumn; }
    }

    @Test
    void globalSchemaIntegrityProbe() throws Exception {
        List<ExpectedFk> expectedFks = new ArrayList<>();

        // Build expected FK set from entity metadata and annotations
        for (EntityType<?> entityType : emf.getMetamodel().getEntities()) {
                        Class<?> javaType = entityType.getJavaType();
                        jakarta.persistence.Table tableAnn = javaType.getAnnotation(jakarta.persistence.Table.class);
                        if (tableAnn == null) continue;
                        String tableName = tableAnn.name();
                        if (tableName == null || tableName.isEmpty()) continue;

                        for (Field field : javaType.getDeclaredFields()) {
                            // Handle ElementCollection / CollectionTable join columns (collection tables create FKs to owner)
                            if (field.getAnnotation(jakarta.persistence.ElementCollection.class) != null) {
                                jakarta.persistence.CollectionTable ct = field.getAnnotation(jakarta.persistence.CollectionTable.class);
                                if (ct != null) {
                                    String collTable = ct.name();
                                    jakarta.persistence.JoinColumn[] joinCols = ct.joinColumns();
                                    if (joinCols != null && joinCols.length > 0) {
                                        for (jakarta.persistence.JoinColumn jc : joinCols) {
                                            String fromColumn = jc.name();
                                            if (fromColumn == null || fromColumn.isEmpty()) {
                                                String toColumn = jc.referencedColumnName();
                                                if (toColumn == null || toColumn.isEmpty()) toColumn = "id";
                                                fromColumn = field.getName() + "_" + toColumn;
                                            }
                                            String toColumn = jc.referencedColumnName();
                                            if (toColumn == null || toColumn.isEmpty()) toColumn = "id";
                                            // collection table join columns reference owner PK — treat as NOT NULL (owner id)
                                            boolean nullable = false;
                                            boolean unique = false;
                                            boolean onDeleteCascade = false;
                                            expectedFks.add(new ExpectedFk(collTable, fromColumn, tableName, toColumn, onDeleteCascade, nullable, unique));
                                        }
                                    } else {
                                        // default join column
                                        String fromColumn = field.getName() + "_id";
                                        expectedFks.add(new ExpectedFk(collTable, fromColumn, tableName, "id", false, true, false));
                                    }
                                }
                            }

                            // Handle ManyToOne
                            if (field.getAnnotation(jakarta.persistence.ManyToOne.class) != null) {
                                // support @JoinColumns (composite) and single @JoinColumn and implicit
                                jakarta.persistence.JoinColumns joinColumns = field.getAnnotation(jakarta.persistence.JoinColumns.class);
                                jakarta.persistence.JoinColumn single = field.getAnnotation(jakarta.persistence.JoinColumn.class);
                                if (joinColumns != null) {
                                    for (jakarta.persistence.JoinColumn jc : joinColumns.value()) {
                                                        buildExpectedFromJoinColumn(expectedFks, tableName, field, jc);
                                    }
                                } else if (single != null) {
                                    buildExpectedFromJoinColumn(expectedFks, tableName, field, single);
                                } else {
                                    // implicit naming: fieldName + _ + referencedPk (default id)
                                    String fromColumn = field.getName() + "_id";
                                    String toColumn = "id";
                                    String referencedTable = resolveReferencedTable(field);
                                    boolean onDeleteCascade = hasCascadeRemove(field);
                                    boolean nullable = true;
                                    boolean unique = false;
                                    if (referencedTable != null) {
                                                        expectedFks.add(new ExpectedFk(tableName, fromColumn, referencedTable, toColumn, onDeleteCascade, nullable, unique));
                                    }
                                }
                }

                            // Handle OneToOne owning side (no mappedBy)
                            jakarta.persistence.OneToOne oto = field.getAnnotation(jakarta.persistence.OneToOne.class);
                            if (oto != null && (oto.mappedBy() == null || oto.mappedBy().isEmpty())) {
                                jakarta.persistence.JoinColumn jc = field.getAnnotation(jakarta.persistence.JoinColumn.class);
                                if (jc != null) {
                                    buildExpectedFromJoinColumn(expectedFks, tableName, field, jc);
                                } else {
                                    String fromColumn = field.getName() + "_id";
                                    String toColumn = "id";
                                    String referencedTable = resolveReferencedTable(field);
                                    boolean onDeleteCascade = hasCascadeRemove(field);
                                    boolean nullable = true;
                                    boolean unique = true; // owning one-to-one is usually unique
                                    if (referencedTable != null) {
                                                        expectedFks.add(new ExpectedFk(tableName, fromColumn, referencedTable, toColumn, onDeleteCascade, nullable, unique));
                                    }
                                }
                            }
                        }
        }

        // Collect actual FKs from SQLite and structural info
        List<ActualFk> actualFks = new ArrayList<>();
        Set<String> actualFkKeys = new HashSet<>();
        Set<String> scannedTables = new HashSet<>();
        try (Connection connection = dataSource.getConnection();
                         Statement stmt = connection.createStatement();
                         ResultSet tablesRs = stmt.executeQuery("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'") ) {
                        while (tablesRs.next()) {
                            String table = tablesRs.getString(1);
                            scannedTables.add(table);
                            // Use a separate Statement to avoid driver-specific ResultSet/Statement interaction
                            try (Statement fkStmt = connection.createStatement();
                                 ResultSet fkRs = fkStmt.executeQuery("PRAGMA foreign_key_list('" + table + "')")) {
                                while (fkRs.next()) {
                                    String fkTable = fkRs.getString(3);
                                    String fkFrom = fkRs.getString(4);
                                    String fkTo = fkRs.getString(5); // may be null when implicit PK
                                    String onUpdate = fkRs.getString(6);
                                    String onDelete = fkRs.getString(7);
                                    ActualFk a = new ActualFk(table, fkFrom, fkTable, fkTo, onDelete, onUpdate);
                                    actualFks.add(a);
                                    actualFkKeys.add(a.key());
                                }
                            }
                        }
        }

        // Compare expected vs actual
        List<String> missing = new ArrayList<>();
        List<String> unexpected = new ArrayList<>();
        List<String> mismatches = new ArrayList<>();

        // Build map of actual by key for quick lookup
        java.util.Map<String, ActualFk> actualByKey = new java.util.HashMap<>();
        for (ActualFk a : actualFks) actualByKey.put(a.key(), a);
        // Track which actual FKs were matched (including tolerant matches where toColumn is NULL)
        java.util.Set<String> matchedActualKeys = new java.util.HashSet<>();

        // Summary counts
        int jpaRelationsInspected = expectedFks.size();
        int sqliteTablesInspected = scannedTables.size();
        int expectedFksCount = expectedFks.size();
        int actualFksCount = actualFks.size();

        // Probe validity checks: ensure we actually inspected metadata and schema
        int jpaEntitiesCount = emf.getMetamodel().getEntities().size();
        if (jpaEntitiesCount == 0) {
            fail("INVALID_PROBE: no JPA entities found in the metamodel — probe did not load application metadata correctly");
        }
        if (sqliteTablesInspected == 0) {
            fail("INVALID_PROBE: no SQLite tables found (sqlite_master returned 0) — probe did not inspect the database schema");
        }
        // Count annotated relationships in entities to detect models that should produce expected FKs
        int annotatedRelationshipCount = 0;
        for (EntityType<?> et : emf.getMetamodel().getEntities()) {
            Class<?> javaType = et.getJavaType();
            for (Field f : javaType.getDeclaredFields()) {
                if (f.getAnnotation(jakarta.persistence.ManyToOne.class) != null
                    || f.getAnnotation(jakarta.persistence.OneToOne.class) != null) {
                    annotatedRelationshipCount++;
                }
            }
        }
        if (annotatedRelationshipCount > 0 && expectedFksCount == 0) {
            fail("INVALID_PROBE: JPA model contains " + annotatedRelationshipCount + " relationship fields, but probe found 0 expected FKs — probe logic failed to build expected FK list");
        }

        for (ExpectedFk ef : expectedFks) {
                        ActualFk match = actualByKey.get(ef.key());
                        if (match == null) {
                            // try tolerant match where 'to' may be NULL in SQLite
                            boolean found = false;
                            for (ActualFk a : actualFks) {
                                if (ef.table.equals(a.table) && ef.fromColumn.equals(a.fromColumn) && ef.referencedTable.equals(a.referencedTable)) {
                                    // accept even if to is null
                                    found = true;
                                    match = a;
                                    // mark this actual as matched for later unexpected detection
                                    matchedActualKeys.add(a.key());
                                    break;
                                }
                            }
                            if (!found) {
                                missing.add("Missing FK: " + ef.key());
                                continue;
                            }
                        } else {
                            // exact key matched: mark actual as matched
                            matchedActualKeys.add(match.key());
                        }

                        // Validate onDelete cascade expectation
                        if (ef.onDeleteCascadeExpected) {
                            if (match.onDelete == null || !"CASCADE".equalsIgnoreCase(match.onDelete)) {
                                mismatches.add(String.format("ON DELETE mismatch for %s - expected CASCADE but was '%s'", ef.key(), match.onDelete));
                            }
                        }

                        // Validate nullable via PRAGMA table_info
                        try (Connection connection = dataSource.getConnection(); Statement stmt = connection.createStatement(); ResultSet colRs = stmt.executeQuery("PRAGMA table_info('" + ef.table + "')")) {
                            boolean colFound = false;
                            while (colRs.next()) {
                                String colName = colRs.getString("name");
                                int notnull = colRs.getInt("notnull");
                                if (ef.fromColumn.equals(colName)) {
                                    colFound = true;
                                    boolean notnullFlag = notnull == 1;
                                    if (ef.nullableExpected && notnullFlag) {
                                                        mismatches.add(String.format("NULLABILITY mismatch for %s - expected nullable but column is NOT NULL", ef.key()));
                                    }
                                    if (!ef.nullableExpected && !notnullFlag) {
                                                        mismatches.add(String.format("NULLABILITY mismatch for %s - expected NOT NULL but column is nullable", ef.key()));
                                    }
                                    break;
                                }
                            }
                            if (!colFound) {
                                mismatches.add(String.format("Column %s not found in table %s for FK check", ef.fromColumn, ef.table));
                            }
                        }

                        // Validate UNIQUE if expected
                        if (ef.uniqueExpected) {
                            boolean foundUniqueIndex = false;
                            try (Connection connection = dataSource.getConnection(); Statement stmt = connection.createStatement(); ResultSet idxRs = stmt.executeQuery("PRAGMA index_list('" + ef.table + "')")) {
                                while (idxRs.next()) {
                                    int unique = idxRs.getInt("unique");
                                    String idxName = idxRs.getString("name");
                                    if (unique == 1) {
                                                        try (ResultSet info = stmt.executeQuery("PRAGMA index_info('" + idxName + "')")) {
                                                            while (info.next()) {
                                                                String col = info.getString(3);
                                                                if (ef.fromColumn.equals(col)) {
                                                                    foundUniqueIndex = true;
                                                                    break;
                                                                }
                                                            }
                                                        }
                                    }
                                    if (foundUniqueIndex) break;
                                }
                            }
                            if (!foundUniqueIndex) {
                                mismatches.add(String.format("UNIQUE constraint missing for %s", ef.key()));
                            }
                        }
        }

        // Find unexpected actual FKs (present in SQLite but not expected by JPA)
        Set<String> expectedKeys = new HashSet<>();
        for (ExpectedFk ef : expectedFks) expectedKeys.add(ef.key());
        for (ActualFk a : actualFks) {
                        if (!expectedKeys.contains(a.key()) && !matchedActualKeys.contains(a.key())) {
                            unexpected.add("Unexpected FK: " + a.key() + " ON DELETE=" + a.onDelete + " ON UPDATE=" + a.onUpdate);
                        }
        }

        // Print an ergonomic summary for CI logs
        int missingCount = missing.size();
        int unexpectedCount = unexpected.size();
        int mismatchesCount = mismatches.size();

        StringBuilder banner = new StringBuilder();
        banner.append("╔════════════════════════════════════════════════════════════════════╗\n");
        banner.append(String.format("║ %-60s %6s ║\n", "GLOBAL SQLITE SCHEMA INTEGRITY", ""));
        banner.append("╠════════════════════════════════════════════════════════════════════╣\n");
        banner.append(String.format("║ JPA relations inspected       : %6d                          ║\n", jpaRelationsInspected));
        banner.append(String.format("║ SQLite tables inspected       : %6d                          ║\n", sqliteTablesInspected));
        banner.append(String.format("║ Expected foreign keys         : %6d                          ║\n", expectedFksCount));
        banner.append(String.format("║ Actual foreign keys           : %6d                          ║\n", actualFksCount));
        banner.append(String.format("║ Missing                       : %6d                          ║\n", missingCount));
        banner.append(String.format("║ Unexpected                    : %6d                          ║\n", unexpectedCount));
        banner.append(String.format("║ Structural mismatches         : %6d                          ║\n", mismatchesCount));
        banner.append("╠════════════════════════════════════════════════════════════════════╣\n");
        String status = (missingCount + unexpectedCount + mismatchesCount == 0) ? "PASS" : "FAIL";
        banner.append(String.format("║ STATUS                        : %-6s                       ║\n", status));
        banner.append("╚════════════════════════════════════════════════════════════════════╝\n");

        System.out.println(banner.toString());

        if (missingCount + unexpectedCount + mismatchesCount > 0) {
            System.out.println("Detailed failures:\n");
            if (missingCount > 0) {
                System.out.println("Missing FKs:");
                for (String s : missing) System.out.println("  - " + s);
                System.out.println();
            }
            if (unexpectedCount > 0) {
                System.out.println("Unexpected FKs (present in SQLite but not expected by JPA):");
                for (String s : unexpected) System.out.println("  - " + s);
                System.out.println();
            }
            if (mismatchesCount > 0) {
                System.out.println("Structural mismatches (nullability / ON DELETE / UNIQUE):");
                for (String s : mismatches) System.out.println("  - " + s);
                System.out.println();
            }

            // Print CREATE TABLE SQL for tables involved in missing FKs to aid debugging
            try (Connection conn = dataSource.getConnection(); Statement s = conn.createStatement()) {
                Set<String> missingTables = new HashSet<>();
                for (String miss : missing) {
                    // miss format: "Missing FK: table::col->ref:refcol"
                    int idx = miss.indexOf("::");
                    if (idx > 0) missingTables.add(miss.substring("Missing FK: ".length(), idx));
                }
                if (!missingTables.isEmpty()) {
                    System.out.println("\nCREATE TABLE statements for missing tables:\n");
                    for (String t : missingTables) {
                        try (ResultSet rs = s.executeQuery("SELECT sql FROM sqlite_master WHERE type='table' AND name='" + t + "'")) {
                            if (rs.next()) {
                                System.out.println("-- " + t + " --");
                                System.out.println(rs.getString(1));
                                System.out.println();
                            } else {
                                System.out.println("-- " + t + " -- (no CREATE TABLE found)");
                            }
                        }
                    }
                }
            } catch (Exception e) {
                System.out.println("Failed to print CREATE TABLE statements: " + e.getMessage());
            }

            fail(String.format("Global SQLite Schema Integrity Probe failed: missing=%d unexpected=%d mismatches=%d", missingCount, unexpectedCount, mismatchesCount));
        }

        // final assertion to make test explicit
        assertEquals(0, missingCount + unexpectedCount + mismatchesCount);
    }

    private void buildExpectedFromJoinColumn(List<ExpectedFk> expectedFks, String tableName, Field field, jakarta.persistence.JoinColumn jc) {
        String fromColumn = jc.name();
        if (fromColumn == null || fromColumn.isEmpty()) {
                        String toColumn = jc.referencedColumnName();
                        if (toColumn == null || toColumn.isEmpty()) toColumn = "id";
                        fromColumn = field.getName() + "_" + toColumn;
        }
        String toColumn = jc.referencedColumnName();
        if (toColumn == null || toColumn.isEmpty()) toColumn = "id";
        String referencedTable = resolveReferencedTable(field);
        boolean onDeleteCascade = false;
        boolean nullable = jc.nullable();
        boolean unique = jc.unique();
        // cascade detection: check if the relationship declares REMOVE or ALL
        onDeleteCascade = hasCascadeRemove(field);
        // If this relationship uses @MapsId (shared PK) then the FK column is effectively the PK and not nullable
        if (field.getAnnotation(jakarta.persistence.MapsId.class) != null) {
                        nullable = false;
        }
        if (referencedTable != null) {
                        expectedFks.add(new ExpectedFk(tableName, fromColumn, referencedTable, toColumn, onDeleteCascade, nullable, unique));
        }
    }

    private String resolveReferencedTable(Field field) {
        Class<?> referencedType = field.getType();
        jakarta.persistence.Table refTableAnn = referencedType.getAnnotation(jakarta.persistence.Table.class);
        if (refTableAnn != null && refTableAnn.name() != null && !refTableAnn.name().isEmpty()) {
                        return refTableAnn.name();
        }
        try {
                        EntityType<?> referencedEntity = emf.getMetamodel().entity(referencedType);
                        jakarta.persistence.Table refAnn = referencedEntity.getJavaType().getAnnotation(jakarta.persistence.Table.class);
                        if (refAnn != null) return refAnn.name();
        } catch (Exception e) {
                        // ignore
        }
        return null;
    }

    private boolean hasCascadeRemove(Field field) {
        jakarta.persistence.ManyToOne mno = field.getAnnotation(jakarta.persistence.ManyToOne.class);
        jakarta.persistence.OneToOne oto = field.getAnnotation(jakarta.persistence.OneToOne.class);
        jakarta.persistence.CascadeType[] cascade = null;
        if (mno != null) cascade = mno.cascade();
        if (oto != null) cascade = oto.cascade();
        if (cascade != null) {
                        for (jakarta.persistence.CascadeType c : cascade) {
                            if (c == jakarta.persistence.CascadeType.REMOVE || c == jakarta.persistence.CascadeType.ALL) return true;
                        }
        }
        return false;
    }
}
