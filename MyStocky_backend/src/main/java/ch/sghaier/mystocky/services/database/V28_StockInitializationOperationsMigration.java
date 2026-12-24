package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

@Component
public class V28_StockInitializationOperationsMigration implements SQLiteSchemaMigration {
    @Override
    public int version() {
        return 28;
    }

    @Override
    public String description() {
        return "Persist stock initialization identity and replay response";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        SQLiteSchemaSupport.execute(connection, "create table if not exists stock_initialization_operations ("
                + "request_key text primary key not null,"
                + "payload_fingerprint text not null,"
                + "response_payload text not null,"
                + "movement_id text not null unique,"
                + "created_at text not null"
                + ")");
    }
}
