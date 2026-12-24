package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

final class SQLiteSchemaSupport {

    private static final Pattern IDENTIFIER = Pattern.compile("[A-Za-z_][A-Za-z0-9_]*");

    private SQLiteSchemaSupport() {
    }

    static boolean tableExists(Connection connection, String tableName) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement(
                "select 1 from sqlite_master where type = 'table' and name = ?")) {
            ps.setString(1, tableName);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    static boolean columnExists(Connection connection, String tableName, String columnName) throws SQLException {
        return columns(connection, tableName).contains(columnName.toLowerCase(Locale.ROOT));
    }

    static Set<String> columns(Connection connection, String tableName) throws SQLException {
        requireIdentifier(tableName);
        Set<String> columns = new HashSet<>();
        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery("pragma table_info(" + tableName + ")")) {
            while (rs.next()) {
                columns.add(rs.getString("name").toLowerCase(Locale.ROOT));
            }
        }
        return columns;
    }

    static boolean indexExists(Connection connection, String indexName) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement(
                "select 1 from sqlite_master where type = 'index' and name = ?")) {
            ps.setString(1, indexName);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    static void execute(Connection connection, String sql) throws SQLException {
        try (Statement stmt = connection.createStatement()) {
            stmt.executeUpdate(sql);
        }
    }

    static void dropIndexIfExists(Connection connection, String indexName) throws SQLException {
        requireIdentifier(indexName);
        execute(connection, "drop index if exists " + indexName);
    }

    static void renameColumnIfExists(Connection connection, String tableName, String oldName, String newName) throws SQLException {
        requireIdentifier(tableName);
        requireIdentifier(oldName);
        requireIdentifier(newName);
        if (columnExists(connection, tableName, oldName)) {
            execute(connection, "alter table " + tableName + " rename column " + oldName + " to " + newName);
        }
    }

    static void dropColumnIfExists(Connection connection, String tableName, String columnName) throws SQLException {
        requireIdentifier(tableName);
        requireIdentifier(columnName);
        if (columnExists(connection, tableName, columnName)) {
            execute(connection, "alter table " + tableName + " drop column " + columnName);
        }
    }

    private static void requireIdentifier(String identifier) {
        if (!IDENTIFIER.matcher(identifier).matches()) {
            throw new IllegalArgumentException("Invalid SQLite identifier: " + identifier);
        }
    }
}
