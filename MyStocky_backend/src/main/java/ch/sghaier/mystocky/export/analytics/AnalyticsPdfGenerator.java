package ch.sghaier.mystocky.export.analytics;

import ch.sghaier.mystocky.dto.export.AgentReportDTO;
import ch.sghaier.mystocky.dto.export.DailyReportDTO;
import ch.sghaier.mystocky.dto.export.ExecutiveReportDTO;
import ch.sghaier.mystocky.dto.export.ProductReportDTO;
import com.itextpdf.text.Document;
import com.itextpdf.text.Element;
import com.itextpdf.text.Font;
import com.itextpdf.text.FontFactory;
import com.itextpdf.text.PageSize;
import com.itextpdf.text.Paragraph;
import com.itextpdf.text.Phrase;
import com.itextpdf.text.pdf.PdfPCell;
import com.itextpdf.text.pdf.PdfPTable;
import com.itextpdf.text.pdf.PdfWriter;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

@Component
public class AnalyticsPdfGenerator {

    private static final Font TITLE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 16);
    private static final Font SUBTITLE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12);
    private static final Font NORMAL = FontFactory.getFont(FontFactory.HELVETICA, 10);
    private static final Font BOLD = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10);
    private static final Font SMALL = FontFactory.getFont(FontFactory.HELVETICA, 8);

    public byte[] generateDailyReport(DailyReportDTO report) {
        return generate(report.getDate() + " - Rapport Journalier", pdf -> {
            addKpiRow(pdf, "Chiffre d'affaires TTC", report.getRevenueTtc());
            addKpiRow(pdf, "Chiffre d'affaires HT", report.getRevenueHt());
            addKpiRow(pdf, "TVA collectee", report.getVatAmount());
            addKpiRow(pdf, "Marge brute HT", report.getGrossProfitHt());
            addEmptyLine(pdf);
            addKpiRow(pdf, "Factures", report.getInvoiceCount());
            addKpiRow(pdf, "Factures payees", report.getPaidInvoiceCount());
            addKpiRow(pdf, "Taux encaissement", report.getPaymentRate(), "%");
            addKpiRow(pdf, "Panier moyen TTC", report.getAverageTicketTtc());
            addEmptyLine(pdf);
            addKpiRow(pdf, "Valeur stock TTC", report.getStockValueTtc());
            addKpiRow(pdf, "Produits actifs", report.getActiveProductCount());
            addEmptyLine(pdf);

            if (!report.getTopProducts().isEmpty()) {
                addSubtitle(pdf, "Top 10 produits");
                PdfPTable table = new PdfPTable(4);
                table.setWidthPercentage(100);
                addHeader(table, "Produit", "Qte", "CA TTC", "Marge");
                for (DailyReportDTO.TopProductLine p : report.getTopProducts()) {
                    addCell(table, p.getProductName());
                    addCell(table, String.valueOf(p.getQtySold()));
                    addCell(table, format(p.getRevenueTtc()));
                    addCell(table, format(p.getGrossProfitHt()));
                }
                pdf.add(table);
            }
        });
    }

    public byte[] generateAgentReport(AgentReportDTO report) {
        return generate("Rapport Agent - " + report.getAgentName(), pdf -> {
            addKpiRow(pdf, "Agent", report.getAgentName());
            addKpiRow(pdf, "Date", report.getDate());
            addKpiRow(pdf, "Statut caisse", report.getCashStatus());
            addEmptyLine(pdf);

            addSubtitle(pdf, "Performance commerciale");
            addKpiRow(pdf, "CA TTC", report.getRevenueTtc());
            addKpiRow(pdf, "CA HT", report.getRevenueHt());
            addKpiRow(pdf, "Marge brute HT", report.getGrossProfitHt());
            addKpiRow(pdf, "Taux marge", report.getMarginRate(), "%");
            addKpiRow(pdf, "Panier moyen", report.getAverageTicketTtc());
            addEmptyLine(pdf);

            addSubtitle(pdf, "Activite");
            addKpiRow(pdf, "Factures", report.getInvoiceCount());
            addKpiRow(pdf, "Factures payees", report.getPaidInvoiceCount());
            addKpiRow(pdf, "Taux encaissement", report.getPaymentRate(), "%");
            addKpiRow(pdf, "Produits vendus", report.getProductSoldQty());
            addKpiRow(pdf, "Retours", report.getReturnCount());
            addEmptyLine(pdf);

            addSubtitle(pdf, "Reconciliation caisse");
            addKpiRow(pdf, "Attendu", report.getExpectedCash());
            addKpiRow(pdf, "Declare", report.getDeclaredCash());
            addKpiRow(pdf, "Ecart", report.getCashDifference());
            addEmptyLine(pdf);

            addSubtitle(pdf, "Session");
            addKpiRow(pdf, "Ouverture", report.getSessionOpenedAt());
            addKpiRow(pdf, "Fermeture", report.getSessionClosedAt());
            addKpiRow(pdf, "Duree (min)", report.getDurationMinutes());
            addKpiRow(pdf, "Auto-cloture", report.isAutoClosed() ? "Oui" : "Non");
        });
    }

    public byte[] generateProductReport(ProductReportDTO report) {
        return generate("Rapport Produits - " + report.getPeriodLabel(), pdf -> {
            if (!report.getTopSelling().isEmpty()) {
                addSubtitle(pdf, "Top 20 ventes");
                PdfPTable table = new PdfPTable(5);
                table.setWidthPercentage(100);
                addHeader(table, "Produit", "Qte", "CA TTC", "Marge", "Tx marge");
                for (ProductReportDTO.ProductLine p : report.getTopSelling()) {
                    addCell(table, p.getProductName());
                    addCell(table, String.valueOf(p.getQtySold()));
                    addCell(table, format(p.getRevenueTtc()));
                    addCell(table, format(p.getGrossProfitHt()));
                    addCell(table, String.format("%.1f%%", p.getMarginRate()));
                }
                pdf.add(table);
            }

            if (!report.getSlowMovers().isEmpty()) {
                addEmptyLine(pdf);
                addSubtitle(pdf, "Produits a rotation lente");
                PdfPTable table = new PdfPTable(3);
                table.setWidthPercentage(100);
                addHeader(table, "Produit", "Qte", "CA TTC");
                for (ProductReportDTO.ProductLine p : report.getSlowMovers()) {
                    addCell(table, p.getProductName());
                    addCell(table, String.valueOf(p.getQtySold()));
                    addCell(table, format(p.getRevenueTtc()));
                }
                pdf.add(table);
            }

            if (!report.getDeadStock().isEmpty()) {
                addEmptyLine(pdf);
                addSubtitle(pdf, "Dead stock (" + report.getDeadStock().size() + " produits)");
                PdfPTable table = new PdfPTable(2);
                table.setWidthPercentage(100);
                addHeader(table, "Produit", "CA TTC");
                for (ProductReportDTO.ProductLine p : report.getDeadStock()) {
                    addCell(table, p.getProductName());
                    addCell(table, format(p.getRevenueTtc()));
                }
                pdf.add(table);
            }

            if (!report.getCategoryBreakdown().isEmpty()) {
                addEmptyLine(pdf);
                addSubtitle(pdf, "Par categorie");
                PdfPTable table = new PdfPTable(4);
                table.setWidthPercentage(100);
                addHeader(table, "Categorie", "CA TTC", "Marge", "Qte");
                for (ProductReportDTO.CategoryLine c : report.getCategoryBreakdown()) {
                    addCell(table, c.getCategoryId());
                    addCell(table, format(c.getRevenueTtc()));
                    addCell(table, format(c.getGrossProfitHt()));
                    addCell(table, String.valueOf(c.getQtySold()));
                }
                pdf.add(table);
            }
        });
    }

    public byte[] generateExecutiveReport(ExecutiveReportDTO report) {
        return generate("Rapport de Direction - " + report.getDate(), pdf -> {
            addSubtitle(pdf, "Synthese globale");
            ExecutiveReportDTO.GlobalSummary g = report.getGlobal();
            addKpiRow(pdf, "CA TTC", g.getRevenueTtc());
            addKpiRow(pdf, "CA HT", g.getRevenueHt());
            addKpiRow(pdf, "Marge brute HT", g.getGrossProfitHt());
            addKpiRow(pdf, "Taux marge", g.getMarginRate(), "%");
            addKpiRow(pdf, "Factures payees", g.getPaidInvoiceCount());
            addKpiRow(pdf, "Taux encaissement", g.getPaymentRate(), "%");
            addKpiRow(pdf, "Agents actifs", g.getActiveAgentCount());
            addKpiRow(pdf, "Anomalies caisse", g.getShortageCount());
            addEmptyLine(pdf);

            if (!report.getTopAgents().isEmpty()) {
                addSubtitle(pdf, "Top agents");
                PdfPTable table = new PdfPTable(5);
                table.setWidthPercentage(100);
                addHeader(table, "Agent", "CA TTC", "Marge", "Tx marge", "Caisse");
                for (ExecutiveReportDTO.AgentSummary a : report.getTopAgents()) {
                    addCell(table, a.getAgentName());
                    addCell(table, format(a.getRevenueTtc()));
                    addCell(table, format(a.getGrossProfitHt()));
                    addCell(table, String.format("%.1f%%", a.getMarginRate()));
                    addCell(table, a.getCashStatus());
                }
                pdf.add(table);
            }

            if (!report.getCashAnomalies().isEmpty()) {
                addEmptyLine(pdf);
                addSubtitle(pdf, "Anomalies caisse");
                PdfPTable table = new PdfPTable(5);
                table.setWidthPercentage(100);
                addHeader(table, "Agent", "Attendu", "Declare", "Ecart", "Statut");
                for (ExecutiveReportDTO.CashAnomaly a : report.getCashAnomalies()) {
                    addCell(table, a.getAgentName());
                    addCell(table, format(a.getExpectedCash()));
                    addCell(table, format(a.getDeclaredCash()));
                    addCell(table, format(a.getDifference()));
                    addCell(table, a.getCashStatus());
                }
                pdf.add(table);
            }

            if (!report.getTopProducts().isEmpty()) {
                addEmptyLine(pdf);
                addSubtitle(pdf, "Top produits");
                PdfPTable table = new PdfPTable(4);
                table.setWidthPercentage(100);
                addHeader(table, "Produit", "Qte", "CA TTC", "Marge");
                for (ExecutiveReportDTO.ProductSummary p : report.getTopProducts()) {
                    addCell(table, p.getProductName());
                    addCell(table, String.valueOf(p.getQtySold()));
                    addCell(table, format(p.getRevenueTtc()));
                    addCell(table, format(p.getGrossProfitHt()));
                }
                pdf.add(table);
            }

            ExecutiveReportDTO.StockAlertSummary alerts = report.getStockAlerts();
            addEmptyLine(pdf);
            addSubtitle(pdf, "Alertes stock");
            addKpiRow(pdf, "Stock bas", alerts.getLowStockCount());
            addKpiRow(pdf, "Dead stock", alerts.getDeadStockCount());
            addKpiRow(pdf, "Valeur stock TTC", alerts.getStockValueTtc());
        });
    }

    // -- helpers --

    private byte[] generate(String title, PdfConsumer consumer) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            Document doc = new Document(PageSize.A4);
            PdfWriter.getInstance(doc, out);
            doc.open();

            Paragraph header = new Paragraph("SMP Lite", TITLE);
            header.setAlignment(Element.ALIGN_CENTER);
            doc.add(header);

            Paragraph sub = new Paragraph(title, SUBTITLE);
            sub.setAlignment(Element.ALIGN_CENTER);
            doc.add(sub);

            Paragraph generated = new Paragraph("Genere le " + LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")), SMALL);
            generated.setAlignment(Element.ALIGN_CENTER);
            doc.add(generated);

            addEmptyLine(doc);
            consumer.accept(doc);

            doc.close();
            return out.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("PDF generation failed", e);
        }
    }

    private void addKpiRow(Document doc, String label, double value) {
        try {
            Paragraph p = new Paragraph();
            p.add(new Phrase(label + ": ", BOLD));
            p.add(new Phrase(format(value), NORMAL));
            doc.add(p);
        } catch (Exception ignored) {}
    }

    private void addKpiRow(Document doc, String label, int value) {
        try {
            Paragraph p = new Paragraph();
            p.add(new Phrase(label + ": ", BOLD));
            p.add(new Phrase(String.valueOf(value), NORMAL));
            doc.add(p);
        } catch (Exception ignored) {}
    }

    private void addKpiRow(Document doc, String label, String value) {
        try {
            Paragraph p = new Paragraph();
            p.add(new Phrase(label + ": ", BOLD));
            p.add(new Phrase(value != null ? value : "-", NORMAL));
            doc.add(p);
        } catch (Exception ignored) {}
    }

    private void addKpiRow(Document doc, String label, double value, String suffix) {
        try {
            Paragraph p = new Paragraph();
            p.add(new Phrase(label + ": ", BOLD));
            p.add(new Phrase(format(value) + " " + suffix, NORMAL));
            doc.add(p);
        } catch (Exception ignored) {}
    }

    private void addSubtitle(Document doc, String text) {
        try {
            Paragraph p = new Paragraph(text, SUBTITLE);
            p.setSpacingBefore(8);
            p.setSpacingAfter(4);
            doc.add(p);
        } catch (Exception ignored) {}
    }

    private void addEmptyLine(Document doc) {
        try {
            doc.add(new Paragraph(" ", NORMAL));
        } catch (Exception ignored) {}
    }

    private void addHeader(PdfPTable table, String... texts) {
        for (String text : texts) {
            PdfPCell cell = new PdfPCell(new Phrase(text, BOLD));
            cell.setBackgroundColor(com.itextpdf.text.BaseColor.LIGHT_GRAY);
            table.addCell(cell);
        }
    }

    private void addCell(PdfPTable table, String text) {
        table.addCell(new PdfPCell(new Phrase(text, NORMAL)));
    }

    @FunctionalInterface
    private interface PdfConsumer {
        void accept(Document doc) throws Exception;
    }

    private static String format(double value) {
        return String.format("%.2f", value);
    }
}
