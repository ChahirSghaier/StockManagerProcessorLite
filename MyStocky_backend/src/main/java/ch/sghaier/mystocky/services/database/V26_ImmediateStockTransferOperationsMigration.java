package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import org.springframework.stereotype.Component;

@Component
public class V26_ImmediateStockTransferOperationsMigration implements SQLiteSchemaMigration {
    @Override
    public int version() {
        return 26;
    }

    @Override
    public String description() {
        return "Persist immediate transfer request identity and replay response";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        SQLiteSchemaSupport.execute(connection, "create table if not exists immediate_stock_transfer_operations ("
                + "request_key text primary key not null,"
                + "transfer_id text not null unique,"
                + "payload_fingerprint text not null,"
                + "response_payload text not null,"
                + "created_at text not null"
                + ")");
    }
}
