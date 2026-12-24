package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;

@Service
public class DatabaseVersionService {

    public static final int LATEST_SCHEMA_VERSION = 39;

    public void ensureVersionTable(Connection connection) throws SQLException {
        SQLiteSchemaSupport.execute(connection,
            "create table if not exists database_version (version integer not null, updated_at timestamp not null)");
    }

    public int currentVersion(Connection connection) throws SQLException {
        ensureVersionTable(connection);
        try (PreparedStatement ps = connection.prepareStatement("select coalesce(max(version), 0) from database_version");
             ResultSet rs = ps.executeQuery()) {
            return rs.next() ? rs.getInt(1) : 0;
        }
    }

    public void markApplied(Connection connection, int version) throws SQLException {
        ensureVersionTable(connection);
        SQLiteSchemaSupport.execute(connection, "delete from database_version");
        try (PreparedStatement ps = connection.prepareStatement(
                "insert into database_version(version, updated_at) values (?, datetime('now'))")) {
            ps.setInt(1, version);
            ps.executeUpdate();
        }
    }
}
