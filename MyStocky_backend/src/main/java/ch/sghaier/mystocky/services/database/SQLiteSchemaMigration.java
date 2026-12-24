package ch.sghaier.mystocky.services.database;

import java.sql.Connection;

public interface SQLiteSchemaMigration {

    int version();

    String description();

    void migrate(Connection connection) throws Exception;
}
