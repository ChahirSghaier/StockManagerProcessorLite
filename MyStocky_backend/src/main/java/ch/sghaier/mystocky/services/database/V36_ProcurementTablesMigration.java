package ch.sghaier.mystocky.services.database;

import java.sql.Connection;
import java.sql.Statement;
import org.springframework.stereotype.Component;

@Component
public class V36_ProcurementTablesMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 36;
    }

    @Override
    public String description() {
        return "Create missing procurement tables";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        try (Statement statement = connection.createStatement()) {
            statement.executeUpdate("CREATE TABLE IF NOT EXISTS procurement_suppliers ("
                    + "id varchar(36) NOT NULL, name varchar(255) NOT NULL, "
                    + "code varchar(255) NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true, "
                    + "matricule_fiscal varchar(32), contact_email varchar(255), phone varchar(50), "
                    + "PRIMARY KEY (id))");
            statement.executeUpdate("CREATE TABLE IF NOT EXISTS purchase_orders ("
                    + "id varchar(36) NOT NULL, supplier_id varchar(36), location_code varchar(255), "
                    + "currency varchar(3), status varchar(255) NOT NULL, created_at timestamp NOT NULL, "
                    + "approved_at timestamp, closed_at timestamp, created_by varchar(255), "
                    + "PRIMARY KEY (id))");
            statement.executeUpdate("CREATE TABLE IF NOT EXISTS purchase_order_lines ("
                    + "id varchar(36) NOT NULL PRIMARY KEY, purchase_order_id varchar(36) NOT NULL, "
                    + "product_id varchar(255) NOT NULL, unit varchar(255), "
                    + "ordered_quantity double NOT NULL, received_quantity double NOT NULL DEFAULT 0, "
                    + "status varchar(255) NOT NULL, unit_price_ht decimal(19,4), gross_ht decimal(19,4), "
                    + "discount_type varchar(255), discount_value decimal(19,4), "
                    + "discount_amount decimal(19,4), net_ht decimal(19,4), "
                    + "vat_applicable boolean NOT NULL DEFAULT false, vat_rate decimal(19,4), "
                    + "vat_amount decimal(19,4), total_ttc decimal(19,4), "
                    + "CONSTRAINT fk_purchase_order_line_order FOREIGN KEY (purchase_order_id) "
                    + "REFERENCES purchase_orders(id) ON DELETE CASCADE)");
        }
    }
}
