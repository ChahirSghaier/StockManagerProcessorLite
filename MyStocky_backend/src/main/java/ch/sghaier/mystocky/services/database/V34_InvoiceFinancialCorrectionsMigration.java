package ch.sghaier.mystocky.services.database;

import org.springframework.stereotype.Component;

import java.sql.Connection;

@Component
public class V34_InvoiceFinancialCorrectionsMigration implements SQLiteSchemaMigration {
    @Override
    public int version() {
        return 34;
    }

    @Override
    public String description() {
        return "Persist linked financial corrections for invoices";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        SQLiteSchemaSupport.execute(connection,
                "create table if not exists invoice_financial_corrections ("
                        + "id text primary key not null, "
                        + "invoice_id text not null, "
                        + "amount_before text not null, "
                        + "amount_after text not null, "
                        + "paid_amount_at_correction text not null, "
                        + "balance_before text not null, "
                        + "balance_after text not null, "
                        + "actor_id text not null, "
                        + "reason text not null, "
                        + "created_at timestamp not null, "
                        + "foreign key (invoice_id) references invoices(id))");
        SQLiteSchemaSupport.execute(connection,
                "create index if not exists idx_invoice_financial_corrections_invoice_created "
                        + "on invoice_financial_corrections(invoice_id, created_at, id)");
    }
}
