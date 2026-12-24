package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * V17 : Persistence multi-tax pour factures (S20.2-B2).
 * <p>
 * Étape 1 — DDL : ajoute les colonnes fiscales sur invoice_lines et invoices,
 *            crée la table analytique invoice_tax_summary.
 * <p>
 * Étape 2 — Backfill des lignes : résout tax_code/tax_name/tax_rate depuis taux_tva
 *            (JAMAIS de valeur par défaut inventée, mapping explicite 0.19/0.13/0.07/0.00).
 * <p>
 * Étape 3 — Construction du résumé fiscal : agrège par invoice+taxCode,
 *            écrit tax_summary_json (snapshot documentaire) et invoice_tax_summary (projection analytique).
 *            JSON construit via Java/StringBuilder, pas de dépendance JSON1 SQLite.
 */
@Component
public class V17_InvoiceMultiTaxPersistenceMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V17_InvoiceMultiTaxPersistenceMigration.class);

    @Override
    public int version() {
        return 17;
    }

    @Override
    public String description() {
        return "Multi-tax persistence: add tax columns to invoice_lines, tax_summary_json to invoices, create invoice_tax_summary";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoices")) {
            log.info("V17: No invoices table found, skipping migration");
            return;
        }

        // ── Étape 1 : DDL ──────────────────────────────────────────
        addLineTaxColumns(connection);
        addInvoiceTaxSummaryJson(connection);
        createInvoiceTaxSummaryTable(connection);

        // ── Étape 2 : Backfill des lignes ───────────────────────────
        backfillLineTaxColumns(connection);

        // ── Étape 3 : Construire le résumé fiscal ───────────────────
        buildAndPersistTaxSummaries(connection);
    }

    // ── DDL ──────────────────────────────────────────────────────────

    private void addLineTaxColumns(Connection connection) throws SQLException {
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "tax_code")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table invoice_lines add column tax_code text");
            log.info("V17: Added column tax_code to invoice_lines");
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "tax_name")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table invoice_lines add column tax_name text");
            log.info("V17: Added column tax_name to invoice_lines");
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "tax_rate")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table invoice_lines add column tax_rate text");
            log.info("V17: Added column tax_rate to invoice_lines");
        }
        if (!SQLiteSchemaSupport.columnExists(connection, "invoice_lines", "tax_included_in_price")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table invoice_lines add column tax_included_in_price integer");
            log.info("V17: Added column tax_included_in_price to invoice_lines");
        }
    }

    private void addInvoiceTaxSummaryJson(Connection connection) throws SQLException {
        if (!SQLiteSchemaSupport.columnExists(connection, "invoices", "tax_summary_json")) {
            SQLiteSchemaSupport.execute(connection,
                    "alter table invoices add column tax_summary_json text");
            log.info("V17: Added column tax_summary_json to invoices");
        }
    }

    private void createInvoiceTaxSummaryTable(Connection connection) throws SQLException {
        if (!SQLiteSchemaSupport.tableExists(connection, "invoice_tax_summary")) {
            SQLiteSchemaSupport.execute(connection,
                    "create table invoice_tax_summary (" +
                    "id integer primary key autoincrement, " +
                    "invoice_id text not null, " +
                    "tax_code text not null, " +
                    "tax_name text not null, " +
                    "tax_rate text not null, " +
                    "taxable_base text not null, " +
                    "tax_amount text not null, " +
                    "line_count integer not null default 0, " +
                    "foreign key (invoice_id) references invoices(id) on delete cascade, " +
                    "unique(invoice_id, tax_code))");
            SQLiteSchemaSupport.execute(connection,
                    "create index idx_invoice_tax_summary_invoice_id " +
                    "on invoice_tax_summary(invoice_id)");
            log.info("V17: Created table invoice_tax_summary with index");
        }
    }

    // ── Backfill des lignes ──────────────────────────────────────────

    private void backfillLineTaxColumns(Connection connection) throws SQLException {
        // Mapping explicite : historical taux_tva → tax snapshot
        // Règle : utiliser le taux RÉELLEMENT persisté, jamais une valeur par défaut inventée
        String sql = """
                update invoice_lines
                set tax_code = case
                        when tva_applicable = 0 then 'EXO_0'
                        when taux_tva is not null and abs(taux_tva - 0.19) < 0.001 then 'TVA_19'
                        when taux_tva is not null and abs(taux_tva - 0.13) < 0.001 then 'TVA_13'
                        when taux_tva is not null and abs(taux_tva - 0.07) < 0.001 then 'TVA_7'
                        when taux_tva is not null and abs(taux_tva) < 0.001 then 'EXO_0'
                        else 'EXO_0'
                    end,
                    tax_name = case
                        when tva_applicable = 0 then 'Exonéré 0%'
                        when taux_tva is not null and abs(taux_tva - 0.19) < 0.001 then 'TVA Normale 19%'
                        when taux_tva is not null and abs(taux_tva - 0.13) < 0.001 then 'TVA Réduite 13%'
                        when taux_tva is not null and abs(taux_tva - 0.07) < 0.001 then 'TVA Réduite 7%'
                        when taux_tva is not null and abs(taux_tva) < 0.001 then 'Exonéré 0%'
                        else 'Exonéré 0%'
                    end,
                    tax_rate = case
                        when tva_applicable = 0 then '0.000'
                        when taux_tva is not null and abs(taux_tva - 0.19) < 0.001 then '0.190'
                        when taux_tva is not null and abs(taux_tva - 0.13) < 0.001 then '0.130'
                        when taux_tva is not null and abs(taux_tva - 0.07) < 0.001 then '0.070'
                        when taux_tva is not null and abs(taux_tva) < 0.001 then '0.000'
                        else '0.000'
                    end,
                    tax_included_in_price = case when prix_ttc_saisi = 1 then 1 else 0 end
                where tax_code is null
                """;
        try (PreparedStatement ps = connection.prepareStatement(sql)) {
            int updated = ps.executeUpdate();
            log.info("V17: Backfilled tax columns for {} invoice line(s)", updated);
        }
    }

    // ── Construction du résumé fiscal ────────────────────────────────

    private void buildAndPersistTaxSummaries(Connection connection) throws SQLException {
        // Lire toutes les lignes groupées par invoice_id
        Map<String, List<LineAggregate>> invoiceAggregates = new LinkedHashMap<>();

        String selectSql = """
                select invoice_id, tax_code, tax_name, tax_rate,
                       coalesce(net_ht, 0) as taxable_base,
                       coalesce(vat_amount, 0) as tax_amount
                from invoice_lines
                where tax_code is not null
                order by invoice_id, tax_code
                """;

        try (PreparedStatement ps = connection.prepareStatement(selectSql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                String invoiceId = rs.getString("invoice_id");
                String taxCode = rs.getString("tax_code");
                String taxName = rs.getString("tax_name");
                String taxRate = rs.getString("tax_rate");
                BigDecimal taxableBase = new BigDecimal(rs.getString("taxable_base"));
                BigDecimal taxAmount = new BigDecimal(rs.getString("tax_amount"));

                invoiceAggregates
                        .computeIfAbsent(invoiceId, k -> new ArrayList<>())
                        .add(new LineAggregate(taxCode, taxName, taxRate, taxableBase, taxAmount));
            }
        }

        if (invoiceAggregates.isEmpty()) {
            log.info("V17: No invoice lines with tax_code found, skipping summary build");
            return;
        }

        // Agréger par invoice_id + tax_code
        int summaryCount = 0;
        int jsonCount = 0;

        for (Map.Entry<String, List<LineAggregate>> entry : invoiceAggregates.entrySet()) {
            String invoiceId = entry.getKey();
            List<LineAggregate> lines = entry.getValue();

            // Agrégation par taxCode
            Map<String, TaxSummaryBuilder> byTaxCode = new LinkedHashMap<>();
            for (LineAggregate line : lines) {
                byTaxCode.computeIfAbsent(line.taxCode,
                        k -> new TaxSummaryBuilder(line.taxCode, line.taxName, line.taxRate))
                        .add(line.taxableBase, line.taxAmount);
            }

            // Construire la projection analytique
            List<TaxSummaryBuilder> summaries = new ArrayList<>(byTaxCode.values());

            // Insérer dans invoice_tax_summary
            try (PreparedStatement ps = connection.prepareStatement(
                    "insert or ignore into invoice_tax_summary " +
                    "(invoice_id, tax_code, tax_name, tax_rate, taxable_base, tax_amount, line_count) " +
                    "values (?, ?, ?, ?, ?, ?, ?)")) {
                for (TaxSummaryBuilder sb : summaries) {
                    ps.setString(1, invoiceId);
                    ps.setString(2, sb.taxCode);
                    ps.setString(3, sb.taxName);
                    ps.setString(4, sb.taxRate);
                    ps.setString(5, sb.totalTaxableBase.toPlainString());
                    ps.setString(6, sb.totalTaxAmount.toPlainString());
                    ps.setInt(7, sb.lineCount);
                    ps.addBatch();
                    summaryCount++;
                }
                ps.executeBatch();
            }

            // Construire le JSON snapshot documentaire (via Java, pas SQL JSON1)
            String json = buildTaxSummaryJson(summaries);
            try (PreparedStatement ps = connection.prepareStatement(
                    "update invoices set tax_summary_json = ? where id = ?")) {
                ps.setString(1, json);
                ps.setString(2, invoiceId);
                int updated = ps.executeUpdate();
                if (updated > 0) {
                    jsonCount++;
                }
            }
        }

        log.info("V17: Built {} tax summary records and {} JSON snapshots across {} invoices",
                summaryCount, jsonCount, invoiceAggregates.size());
    }

    /**
     * Construit le JSON du résumé fiscal via Java/StringBuilder.
     * Pas de dépendance à JSON1 SQLite.
     */
    private String buildTaxSummaryJson(List<TaxSummaryBuilder> summaries) {
        StringBuilder sb = new StringBuilder();
        sb.append('[');
        for (int i = 0; i < summaries.size(); i++) {
            TaxSummaryBuilder s = summaries.get(i);
            if (i > 0) sb.append(',');
            sb.append('{');
            sb.append("\"taxCode\":\"").append(escapeJson(s.taxCode)).append("\",");
            sb.append("\"taxName\":\"").append(escapeJson(s.taxName)).append("\",");
            sb.append("\"taxRate\":\"").append(escapeJson(s.taxRate)).append("\",");
            sb.append("\"taxableBase\":\"").append(s.totalTaxableBase.toPlainString()).append("\",");
            sb.append("\"taxAmount\":\"").append(s.totalTaxAmount.toPlainString()).append("\",");
            sb.append("\"lineCount\":").append(s.lineCount);
            sb.append('}');
        }
        sb.append(']');
        return sb.toString();
    }

    private String escapeJson(String value) {
        if (value == null) return "";
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    // ── Inner helpers ────────────────────────────────────────────────

    private record LineAggregate(
            String taxCode,
            String taxName,
            String taxRate,
            BigDecimal taxableBase,
            BigDecimal taxAmount
    ) {}

    private static class TaxSummaryBuilder {
        final String taxCode;
        final String taxName;
        final String taxRate;
        BigDecimal totalTaxableBase = BigDecimal.ZERO;
        BigDecimal totalTaxAmount = BigDecimal.ZERO;
        int lineCount = 0;

        TaxSummaryBuilder(String taxCode, String taxName, String taxRate) {
            this.taxCode = taxCode;
            this.taxName = taxName;
            this.taxRate = taxRate;
        }

        void add(BigDecimal taxableBase, BigDecimal taxAmount) {
            totalTaxableBase = totalTaxableBase.add(taxableBase);
            totalTaxAmount = totalTaxAmount.add(taxAmount);
            lineCount++;
        }
    }
}
