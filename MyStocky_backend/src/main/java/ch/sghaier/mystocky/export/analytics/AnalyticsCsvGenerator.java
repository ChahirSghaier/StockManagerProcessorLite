package ch.sghaier.mystocky.export.analytics;

import ch.sghaier.mystocky.dto.export.AgentReportDTO;
import ch.sghaier.mystocky.dto.export.DailyReportDTO;
import ch.sghaier.mystocky.dto.export.ProductReportDTO;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;

@Component
public class AnalyticsCsvGenerator {

    public byte[] generateDailyReport(DailyReportDTO report) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PrintWriter w = new PrintWriter(new OutputStreamWriter(out, StandardCharsets.UTF_8));
        w.println("\"Rapport Journalier\",\"" + report.getDate() + "\"");
        w.println();
        w.println("Indicateur,Valeur");
        w.println("\"CA TTC\"," + report.getRevenueTtc());
        w.println("\"CA HT\"," + report.getRevenueHt());
        w.println("\"TVA\"," + report.getVatAmount());
        w.println("\"Marge brute HT\"," + report.getGrossProfitHt());
        w.println("\"Factures\"," + report.getInvoiceCount());
        w.println("\"Factures payees\"," + report.getPaidInvoiceCount());
        w.println("\"Taux encaissement\"," + report.getPaymentRate());
        w.println("\"Panier moyen\"," + report.getAverageTicketTtc());
        w.println("\"Valeur stock\"," + report.getStockValueTtc());
        w.println("\"Produits actifs\"," + report.getActiveProductCount());
        w.println();
        if (!report.getTopProducts().isEmpty()) {
            w.println("Top 10 produits");
            w.println("Produit,Quantite,CA TTC,Marge");
            for (DailyReportDTO.TopProductLine p : report.getTopProducts()) {
                w.println(escape(p.getProductName()) + "," + p.getQtySold() + "," + p.getRevenueTtc() + "," + p.getGrossProfitHt());
            }
        }
        w.flush();
        return out.toByteArray();
    }

    public byte[] generateAgentReport(AgentReportDTO report) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PrintWriter w = new PrintWriter(new OutputStreamWriter(out, StandardCharsets.UTF_8));
        w.println("\"Rapport Agent\",\"" + report.getAgentName() + "\",\"" + report.getDate() + "\"");
        w.println();
        w.println("Indicateur,Valeur");
        w.println("\"CA TTC\"," + report.getRevenueTtc());
        w.println("\"CA HT\"," + report.getRevenueHt());
        w.println("\"Marge brute\"," + report.getGrossProfitHt());
        w.println("\"Taux marge\"," + report.getMarginRate());
        w.println("\"Factures\"," + report.getInvoiceCount());
        w.println("\"Factures payees\"," + report.getPaidInvoiceCount());
        w.println("\"Taux encaissement\"," + report.getPaymentRate());
        w.println("\"Produits vendus\"," + report.getProductSoldQty());
        w.println("\"Retours\"," + report.getReturnCount());
        w.println("\"Caisse attendu\"," + report.getExpectedCash());
        w.println("\"Caisse declare\"," + report.getDeclaredCash());
        w.println("\"Ecart caisse\"," + report.getCashDifference());
        w.println("\"Statut caisse\",\"" + report.getCashStatus() + "\"");
        w.println("\"Duree (min)\"," + report.getDurationMinutes());
        w.println("\"Auto-cloture\",\"" + (report.isAutoClosed() ? "Oui" : "Non") + "\"");
        w.flush();
        return out.toByteArray();
    }

    public byte[] generateProductReport(ProductReportDTO report) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PrintWriter w = new PrintWriter(new OutputStreamWriter(out, StandardCharsets.UTF_8));
        w.println("\"Rapport Produits - " + report.getPeriodLabel() + "\"");
        w.println();
        if (!report.getTopSelling().isEmpty()) {
            w.println("Top ventes");
            w.println("Produit,Quantite,CA TTC,Marge,Tx marge");
            for (ProductReportDTO.ProductLine p : report.getTopSelling()) {
                w.println(escape(p.getProductName()) + "," + p.getQtySold() + "," + p.getRevenueTtc() + "," + p.getGrossProfitHt() + "," + String.format("%.1f", p.getMarginRate()));
            }
            w.println();
        }
        if (!report.getSlowMovers().isEmpty()) {
            w.println("Rotation lente");
            w.println("Produit,Quantite,CA TTC");
            for (ProductReportDTO.ProductLine p : report.getSlowMovers()) {
                w.println(escape(p.getProductName()) + "," + p.getQtySold() + "," + p.getRevenueTtc());
            }
            w.println();
        }
        if (!report.getDeadStock().isEmpty()) {
            w.println("Dead stock");
            w.println("Produit,CA TTC");
            for (ProductReportDTO.ProductLine p : report.getDeadStock()) {
                w.println(escape(p.getProductName()) + "," + p.getRevenueTtc());
            }
        }
        w.flush();
        return out.toByteArray();
    }

    public byte[] generateAgentFactsCsv(String agentId, java.util.List<ch.sghaier.mystocky.domain.entity.AgentDailyFinancialFactJpa> facts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PrintWriter w = new PrintWriter(new OutputStreamWriter(out, StandardCharsets.UTF_8));
        w.println("Date,CA TTC,CA HT,Marge brute,Factures,Payees,Encaisse,Vendu,Retours,Caisse Attendu,Caisse Declare,Ecart,Statut Caisse");
        for (ch.sghaier.mystocky.domain.entity.AgentDailyFinancialFactJpa f : facts) {
            w.println(f.getFactDate() + ","
                    + f.getRevenueTtc() + ","
                    + f.getRevenueHt() + ","
                    + f.getGrossProfitHt() + ","
                    + f.getInvoiceCount() + ","
                    + f.getPaidInvoiceCount() + ","
                    + f.getPaymentRate() + ","
                    + f.getProductSoldQty() + ","
                    + f.getReturnCount() + ","
                    + f.getExpectedCash() + ","
                    + f.getDeclaredCash() + ","
                    + f.getCashDifference() + ","
                    + f.getCashStatus());
        }
        w.flush();
        return out.toByteArray();
    }

    private static String escape(String value) {
        if (value == null) return "\"\"";
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }
}
