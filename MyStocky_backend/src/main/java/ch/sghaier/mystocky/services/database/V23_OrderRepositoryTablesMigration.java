package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;
import java.sql.Connection;
import java.sql.Statement;

@Component
public class V23_OrderRepositoryTablesMigration implements SQLiteSchemaMigration {
    @Override
    public int version() { return 23; }

    @Override
    public String description() { return "Add durable tables for return, sales, and transfer orders"; }

    @Override
    public void migrate(Connection connection) throws Exception {
        try (Statement statement = connection.createStatement()) {
            statement.executeUpdate("CREATE TABLE IF NOT EXISTS return_orders ("
                + "id varchar(36) NOT NULL PRIMARY KEY, status varchar(32) NOT NULL, "
                + "direction varchar(32) NOT NULL, location_code varchar(255), "
                + "created_at varchar(30) NOT NULL, completed_at varchar(30), created_by varchar(255))");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_return_orders_status_created "
                + "ON return_orders(status, created_at)");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_return_orders_location_created "
                + "ON return_orders(location_code, created_at)");
            statement.executeUpdate("CREATE TABLE IF NOT EXISTS return_order_lines ("
                + "id varchar(36) NOT NULL PRIMARY KEY, return_order_id varchar(36) NOT NULL, "
                + "line_order integer NOT NULL, product_id varchar(255), unit varchar(255), "
                + "quantity double NOT NULL, original_movement_id varchar(255), reason varchar(255), "
                + "FOREIGN KEY(return_order_id) REFERENCES return_orders(id) ON DELETE CASCADE)");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_return_order_lines_order "
                + "ON return_order_lines(return_order_id, line_order)");

            statement.executeUpdate("CREATE TABLE IF NOT EXISTS sales_orders ("
                + "id varchar(36) NOT NULL PRIMARY KEY, status varchar(32) NOT NULL, "
                + "created_at varchar(30) NOT NULL, fulfilled_at varchar(30), created_by varchar(255))");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_sales_orders_status_created "
                + "ON sales_orders(status, created_at)");
            statement.executeUpdate("CREATE TABLE IF NOT EXISTS sales_order_lines ("
                + "id varchar(36) NOT NULL PRIMARY KEY, sales_order_id varchar(36) NOT NULL, "
                + "line_order integer NOT NULL, product_id varchar(255), unit varchar(255), "
                + "quantity double NOT NULL, reservation_id varchar(255), fulfilled boolean NOT NULL, "
                + "FOREIGN KEY(sales_order_id) REFERENCES sales_orders(id) ON DELETE CASCADE)");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_sales_order_lines_order "
                + "ON sales_order_lines(sales_order_id, line_order)");

            statement.executeUpdate("CREATE TABLE IF NOT EXISTS transfer_orders ("
                + "id varchar(36) NOT NULL PRIMARY KEY, source_location_code varchar(255), "
                + "destination_location_code varchar(255), status varchar(32) NOT NULL, "
                + "created_at varchar(30) NOT NULL, executed_at varchar(30), created_by varchar(255))");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_transfer_orders_status_created "
                + "ON transfer_orders(status, created_at)");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_transfer_orders_source_created "
                + "ON transfer_orders(source_location_code, created_at)");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_transfer_orders_destination_created "
                + "ON transfer_orders(destination_location_code, created_at)");
            statement.executeUpdate("CREATE TABLE IF NOT EXISTS transfer_order_lines ("
                + "id varchar(36) NOT NULL PRIMARY KEY, transfer_order_id varchar(36) NOT NULL, "
                + "line_order integer NOT NULL, product_id varchar(255), unit varchar(255), "
                + "quantity double NOT NULL, "
                + "FOREIGN KEY(transfer_order_id) REFERENCES transfer_orders(id) ON DELETE CASCADE)");
            statement.executeUpdate("CREATE INDEX IF NOT EXISTS idx_transfer_order_lines_order "
                + "ON transfer_order_lines(transfer_order_id, line_order)");
        }
    }
}
