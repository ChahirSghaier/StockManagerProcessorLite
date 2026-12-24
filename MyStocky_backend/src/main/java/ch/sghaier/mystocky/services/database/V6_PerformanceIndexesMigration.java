package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

@Component
public class V6_PerformanceIndexesMigration implements SQLiteSchemaMigration {

    private static final String[] INDEX_STATEMENTS = {
            // stock_movements
            "create index if not exists idx_movements_product on stock_movements(product_id)",
            "create index if not exists idx_movements_timestamp on stock_movements(timestamp)",
            "create index if not exists idx_movements_product_timestamp on stock_movements(product_id, timestamp)",
            "create index if not exists idx_movements_type on stock_movements(type)",
            // invoices
            "create index if not exists idx_invoices_date_creation on invoices(date_creation)",
            "create index if not exists idx_invoices_customer on invoices(customer_long_id)",
            "create index if not exists idx_invoices_type on invoices(type)",
            "create index if not exists idx_invoices_statut on invoices(statut)",
            "create index if not exists idx_invoices_type_statut_date on invoices(type, statut, date_creation)",
            // invoice_lines
            "create index if not exists idx_invlines_invoice on invoice_lines(invoice_id)",
            "create index if not exists idx_invlines_product on invoice_lines(product_id)",
            // inventory_sessions
            "create index if not exists idx_inv_sessions_status on inventory_sessions(status)",
            "create index if not exists idx_inv_sessions_location on inventory_sessions(location_code)",
            // inventory_session_lines
            "create index if not exists idx_inv_lines_session on inventory_session_lines(session_id)",
            "create index if not exists idx_inv_lines_product on inventory_session_lines(product_id)",
            "create index if not exists idx_inv_lines_status on inventory_session_lines(status)",
            // customers
            "create index if not exists idx_customers_active_fullname on customers(active, full_name)",
            "create index if not exists idx_customers_active on customers(active)",
            // notifications
            "create index if not exists idx_notifications_user_created on notifications(user_id, created_at)",
            "create index if not exists idx_notifications_user_lu on notifications(user_id, lu)",
            // audit_logs
            "create index if not exists idx_audit_timestamp on audit_logs(timestamp)",
            "create index if not exists idx_audit_entity on audit_logs(entity_type, entity_id)",
            "create index if not exists idx_audit_user on audit_logs(user_id)",
            // service_definitions
            "create index if not exists idx_servicedef_active_sort on service_definitions(active, sort_order)",
            // promotion_definitions
            "create index if not exists idx_promotions_active on promotion_definitions(active, start_date, end_date)",
            // invoice_payments
            "create index if not exists idx_invpayments_invoice on invoice_payments(invoice_id)",
            // invoice_returns
            "create index if not exists idx_invreturns_invoice on invoice_returns(invoice_id)",
            // product_images
            "create index if not exists idx_prodimages_product on product_images(product_id)",
            // product_pricing
            "create index if not exists idx_prodpricing_product on product_pricing(product_id)",
            // void and user resources
            "create index if not exists idx_movements_reference on stock_movements(reference_id)",
            "create index if not exists idx_notifications_type on notifications(type)",
            "create index if not exists idx_audit_action on audit_logs(action)",
            "create index if not exists idx_intent_kind on intent_logs(kind)",
            "create index if not exists idx_intent_emitted on intent_logs(emitted_at)"
    };

    @Override
    public int version() {
        return 6;
    }

    @Override
    public String description() {
        return "Add performance indexes on high-volume tables (stock_movements, invoices, inventory_sessions, etc.)";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        for (String statement : INDEX_STATEMENTS) {
            SQLiteSchemaSupport.execute(connection, statement);
        }
    }
}
