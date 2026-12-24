package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import org.springframework.stereotype.Component;

@Component
public class V25_AgentDailySessionRefundColumnsMigration implements SQLiteSchemaMigration {
    @Override
    public int version() {
        return 25;
    }

    @Override
    public String description() {
        return "Add refund counters expected by agent daily session persistence";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "agent_daily_sessions")) {
            return;
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "agent_daily_sessions", "refund_count")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE agent_daily_sessions ADD COLUMN refund_count integer NOT NULL DEFAULT 0");
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "agent_daily_sessions", "total_refund_amount")) {
            SQLiteSchemaSupport.execute(connection,
                    "ALTER TABLE agent_daily_sessions ADD COLUMN total_refund_amount float");
        }
    }
}
