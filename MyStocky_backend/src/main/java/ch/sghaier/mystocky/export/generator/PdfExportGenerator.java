package ch.sghaier.mystocky.export.generator;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.domain.entity.UiConfigJpa.EnterpriseSignatureConfigJpa;
import ch.sghaier.mystocky.domain.entity.UiConfigJpa;
import ch.sghaier.mystocky.entities.facture.EInvoiceSignatureData;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.export.dto.ExportFormat;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.export.generator.invoice.InvoiceQrGeneratorService;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;
import ch.sghaier.mystocky.export.providers.ExportContext;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.UiConfigService;

import ch.sghaier.mystocky.services.facture.InvoiceTraceabilityService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.services.produit.CommercialUnitSemanticsService;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import com.itextpdf.text.BaseColor;
import com.itextpdf.text.DocumentException;
import com.itextpdf.text.Document;
import com.itextpdf.text.Element;
import com.itextpdf.text.Font;
import com.itextpdf.text.FontFactory;
import com.itextpdf.text.Image;
import com.itextpdf.text.PageSize;
import com.itextpdf.text.Paragraph;
import com.itextpdf.text.Phrase;
import com.itextpdf.text.Rectangle;
import com.itextpdf.text.pdf.BaseFont;
import com.itextpdf.text.pdf.BarcodeQRCode;
import com.itextpdf.text.pdf.PdfPCell;
import com.itextpdf.text.pdf.PdfPTable;
import com.itextpdf.text.pdf.PdfWriter;
import com.itextpdf.text.pdf.draw.LineSeparator;
import lombok.RequiredArgsConstructor;
import org.apache.commons.io.output.ByteArrayOutputStream;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.io.IOException;
import java.io.InputStream;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Component
@RequiredArgsConstructor
public class PdfExportGenerator implements ExportGenerator {

    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final DateTimeFormatter RECEIPT_REFERENCE_TIME_FORMATTER = DateTimeFormatter.ofPattern("yyyyMMddHHmm");
    private static final int RECEIPT_QR_MATRIX_SIZE = 180;
    private static final float RECEIPT_QR_RENDER_SIZE = 130f;
    private static final BaseColor A4_DARK = new BaseColor(15, 23, 42);
    private static final BaseColor A4_MUTED = new BaseColor(100, 116, 139);
    private static final BaseColor A4_BORDER = new BaseColor(203, 213, 225);
    private static final BaseColor A4_SOFT = new BaseColor(248, 250, 252);
    private static final BaseColor A4_SUCCESS_SOFT = new BaseColor(240, 253, 244);
    private static final BaseColor A4_SUCCESS = new BaseColor(22, 101, 52);
    private static final BaseColor A4_SALE_HEADER = new BaseColor(4, 120, 87);
    private static final BaseColor A4_SALE_ACCENT = new BaseColor(16, 185, 129);

    private final UiConfigService uiConfigService;
    private final JpaProductRepository jpaProductRepository;
    private final CommercialUnitSemanticsService commercialUnitSemanticsService;
    private final InvoiceQrGeneratorService invoiceQrGeneratorService;
    private final InvoiceTraceabilityService invoiceTraceabilityService;
    private final ProductJsonParser productJsonParser;
    private final CompanyConfigService companyConfigService;

    @Override
    public ExportFormat supports() {
        return ExportFormat.PDF;
    }

    @Override
    public byte[] generate(ExportContext context) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            Document document = new Document(PageSize.A4, 28f, 28f, 32f, 32f);

            PdfWriter.getInstance(document, out);
            document.open();

            Font sectionFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12);
            Font normalFont = FontFactory.getFont(FontFactory.HELVETICA, 10);
            if (context.getReceiptFacture() != null) {
                addReceiptSection(document, context);
            } else {
                addAnalyticalReport(document, context, sectionFont, normalFont);
            }

            document.close();
            return out.toByteArray();

        } catch (Exception e) {
            throw new IllegalStateException("Erreur generation PDF", e);
        }
    }

    private void addReceiptSection(
            Document document,
            ExportContext context
    ) throws Exception {
        Facture facture = context.getReceiptFacture();
        String receiptReference = buildReceiptReference(facture);
        ReceiptLanguage language = Objects.requireNonNull(context.getReceiptLanguage(), "Receipt language is required");
        ReceiptLabels labels = ReceiptLabels.forLanguage(language);
        ReceiptFonts fonts = createReceiptFonts(language);
        boolean rtl = language == ReceiptLanguage.AR;
        CompanyConfigService.ReceiptCompanyDetails company = companyConfigService.getReceiptCompanyDetails();

        addReceiptParagraph(document, safe(company != null ? company.name() : null), receiptFont(fonts, true, 18, A4_DARK), Element.ALIGN_CENTER, rtl);
        addReceiptParagraphIfPresent(document, company != null ? company.address() : null, receiptFont(fonts, false, 9, A4_MUTED), Element.ALIGN_CENTER, rtl);
        addReceiptParagraphIfPresent(document, company != null ? company.phone() : null, receiptFont(fonts, false, 9, A4_MUTED), Element.ALIGN_CENTER, rtl);

        Paragraph title = new Paragraph(labels.title(), receiptFont(fonts, true, 15, A4_SUCCESS));
        title.setAlignment(Element.ALIGN_CENTER);
        title.setSpacingBefore(8f);
        title.setSpacingAfter(12f);
        addReceiptParagraph(document, title, rtl);

        PdfPTable invoiceInfo = new PdfPTable(new float[]{1f, 1f, 1.4f});
        invoiceInfo.setWidthPercentage(100);
        setRunDirection(invoiceInfo, rtl);
        addReceiptSummaryCell(invoiceInfo, labels.invoiceNumber(), safe(facture.getNumeroFacture()), fonts, rtl);
        addReceiptSummaryCell(invoiceInfo, labels.date(), safeDate(facture.getDateEmission()), fonts, rtl);
        addReceiptSummaryCell(invoiceInfo, labels.customer(), facture.getAcheteur() != null ? safe(facture.getAcheteur().getNom()) : labels.walkInCustomer(), fonts, rtl);
        document.add(invoiceInfo);

        document.add(createReceiptLinesTable(facture, labels, fonts, rtl));
        PdfPTable taxBreakdown = createReceiptTaxBreakdownTable(facture, labels, fonts, rtl);
        if (taxBreakdown != null) {
            document.add(taxBreakdown);
        } else {
            Paragraph unavailable = new Paragraph(labels.taxDetailUnavailable(), receiptFont(fonts, false, 8, A4_MUTED));
            unavailable.setSpacingBefore(6f);
            unavailable.setAlignment(rtl ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
            addReceiptParagraph(document, unavailable, rtl);
        }

        PdfPTable totals = new PdfPTable(new float[]{1.4f, 1f});
        totals.setWidthPercentage(54f);
        setRunDirection(totals, rtl);
        totals.setHorizontalAlignment(rtl ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT);
        totals.setSpacingBefore(12f);
        addReceiptTotalRow(totals, labels.totalHt(), companyConfigService.formatCurrency(facture.getMontantHT()), fonts, rtl, false, false);
        addReceiptTotalRow(totals, labels.totalVat(), companyConfigService.formatCurrency(facture.getTva()), fonts, rtl, false, false);
        addReceiptTotalRow(totals, labels.totalTtc(), companyConfigService.formatCurrency(facture.getMontantTTC()), fonts, rtl, false, false);
        if (facture.getRemiseGlobale() != null && facture.getRemiseGlobale().signum() > 0) {
            addReceiptTotalRow(totals, labels.globalDiscount(), "- " + companyConfigService.formatCurrency(facture.getRemiseGlobale()), fonts, rtl, false, false);
        }
        addReceiptTotalRow(totals, labels.netToCollect(), companyConfigService.formatCurrency(facture.netAEncaisser()), fonts, rtl, false, true);
        document.add(totals);

        PdfPTable payment = new PdfPTable(new float[]{1.4f, 1f});
        payment.setWidthPercentage(54f);
        setRunDirection(payment, rtl);
        payment.setHorizontalAlignment(rtl ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT);
        payment.setSpacingBefore(8f);
        addReceiptTotalRow(payment, labels.paymentMethod(), labels.paymentMode(facture.getModePaiement()), fonts, rtl, rtl, false);
        addReceiptTotalRow(payment, labels.amountPaid(), companyConfigService.formatCurrency(facture.getMontantPaye()), fonts, rtl, false, false);
        addReceiptTotalRow(payment, labels.remaining(), companyConfigService.formatCurrency(facture.getResteAPayer()), fonts, rtl, false, false);
        document.add(payment);

        Paragraph thanks = new Paragraph(labels.thankYou(), receiptFont(fonts, true, 12, A4_DARK));
        thanks.setAlignment(Element.ALIGN_CENTER);
        thanks.setSpacingBefore(22f);
        addReceiptParagraph(document, thanks, rtl);

        if (Boolean.TRUE.equals(context.getIncludeQr())) {
            addReceiptQrCode(document, buildReceiptQrPayload(context, facture, receiptReference), labels, fonts, rtl);
        }

        if (context.getReceiptNotes() != null && !context.getReceiptNotes().isBlank()) {
            document.add(new Paragraph(" "));
            addReceiptParagraph(document, labels.notes() + " " + context.getReceiptNotes().trim(), receiptFont(fonts, false, 10, A4_DARK), rtl ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT, rtl);
        }
    }

    private PdfPTable createReceiptTaxBreakdownTable(
            Facture facture, ReceiptLabels labels, ReceiptFonts fonts, boolean rtl) {
        List<ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary> summary =
                facture == null ? null : facture.getTaxSummary();
        if (summary == null || summary.isEmpty()) return null;

        PdfPTable table = new PdfPTable(new float[]{2.1f, 1f, 1.1f, 1.1f, .7f});
        table.setWidthPercentage(100);
        table.setSpacingBefore(8f);
        table.setSpacingAfter(4f);
        table.setHeaderRows(2);
        table.setSplitLate(false);
        setRunDirection(table, rtl);

        PdfPCell title = new PdfPCell(new Phrase(labels.taxBreakdown(), receiptFont(fonts, true, 10, A4_DARK)));
        title.setColspan(5);
        title.setPadding(6f);
        title.setBackgroundColor(A4_SOFT);
        title.setBorderColor(A4_BORDER);
        table.addCell(title);
        addReceiptTaxHeader(table, labels.taxCode(), fonts, rtl);
        addReceiptTaxHeader(table, labels.taxRate(), fonts, rtl);
        addReceiptTaxHeader(table, labels.taxBase(), fonts, rtl);
        addReceiptTaxHeader(table, labels.taxAmount(), fonts, rtl);
        addReceiptTaxHeader(table, labels.lineCount(), fonts, rtl);

        for (ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary tax : summary) {
            String rate = tax.taxRate().multiply(new BigDecimal("100"))
                    .stripTrailingZeros().toPlainString() + "%";
            String taxName = safe(labels.taxName(tax.taxCode(), tax.taxName()));
            String treatment = labels.taxTreatment(tax.taxTreatment());
            String description = safe(tax.taxCode()) + " - " + taxName + " (" + treatment + ")";
            addReceiptTaxCell(table, description, fonts, rtl, Element.ALIGN_LEFT);
            addReceiptTaxCell(table, rate, fonts, rtl, Element.ALIGN_RIGHT);
            addReceiptTaxCell(table, companyConfigService.formatCurrency(tax.taxableBase()),
                    fonts, rtl, Element.ALIGN_RIGHT);
            addReceiptTaxCell(table, companyConfigService.formatCurrency(tax.taxAmount()),
                    fonts, rtl, Element.ALIGN_RIGHT);
            addReceiptTaxCell(table, String.valueOf(tax.lineCount()), fonts, rtl, Element.ALIGN_RIGHT);
        }
        return table;
    }

    private void addReceiptTaxHeader(PdfPTable table, String value, ReceiptFonts fonts, boolean rtl) {
        PdfPCell cell = new PdfPCell(new Phrase(value, receiptFont(fonts, true, 7, BaseColor.WHITE)));
        cell.setBackgroundColor(A4_DARK);
        cell.setBorderColor(A4_BORDER);
        cell.setPadding(5f);
        cell.setHorizontalAlignment(rtl ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
        table.addCell(cell);
    }

    private void addReceiptTaxCell(PdfPTable table, String value, ReceiptFonts fonts, boolean rtl, int alignment) {
        PdfPCell cell = new PdfPCell(new Phrase(value, receiptFont(fonts, false, 7, A4_DARK)));
        cell.setBorderColor(A4_BORDER);
        cell.setPadding(5f);
        cell.setHorizontalAlignment(rtl && alignment == Element.ALIGN_LEFT
                ? Element.ALIGN_RIGHT
                : rtl && alignment == Element.ALIGN_RIGHT ? Element.ALIGN_LEFT : alignment);
        table.addCell(cell);
    }

    private ReceiptFonts createReceiptFonts(ReceiptLanguage language) throws IOException, DocumentException {
        if (language != ReceiptLanguage.AR) {
            return new ReceiptFonts(null, null);
        }
        BaseFont regular = createEmbeddedFont("/fonts/NotoSansArabic-Regular.ttf");
        BaseFont bold = createEmbeddedFont("/fonts/NotoSansArabic-Bold.ttf");
        return new ReceiptFonts(regular, bold);
    }

    private BaseFont createEmbeddedFont(String resourcePath) throws IOException, DocumentException {
        try (InputStream stream = PdfExportGenerator.class.getResourceAsStream(resourcePath)) {
            if (stream == null) {
                throw new IOException("Required receipt font is missing: " + resourcePath);
            }
            return BaseFont.createFont(resourcePath, BaseFont.IDENTITY_H, BaseFont.EMBEDDED, true, stream.readAllBytes(), null);
        }
    }

    private Font receiptFont(ReceiptFonts fonts, boolean bold, float size, BaseColor color) {
        if (fonts.regular() != null) {
            return new Font(bold ? fonts.bold() : fonts.regular(), size, Font.NORMAL, color);
        }
        return FontFactory.getFont(bold ? FontFactory.HELVETICA_BOLD : FontFactory.HELVETICA, size, color);
    }

    private void addReceiptParagraphIfPresent(Document document, String value, Font font, int alignment, boolean rtl) throws Exception {
        if (value == null || value.isBlank()) {
            return;
        }
        addReceiptParagraph(document, value.trim(), font, alignment, rtl);
    }

    private void addReceiptParagraph(Document document, String text, Font font, int alignment, boolean rtl) throws Exception {
        Paragraph paragraph = new Paragraph(text, font);
        paragraph.setAlignment(alignment);
        addReceiptParagraph(document, paragraph, rtl);
    }

    private void addReceiptParagraph(Document document, Paragraph paragraph, boolean rtl) throws Exception {
        if (!rtl) {
            document.add(paragraph);
            return;
        }
        PdfPTable wrapper = new PdfPTable(1);
        wrapper.setWidthPercentage(100);
        wrapper.setRunDirection(PdfWriter.RUN_DIRECTION_RTL);
        PdfPCell cell = new PdfPCell();
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setPadding(0f);
        cell.setRunDirection(PdfWriter.RUN_DIRECTION_RTL);
        cell.addElement(paragraph);
        wrapper.addCell(cell);
        document.add(wrapper);
    }

    private void addReceiptSummaryCell(PdfPTable table, String label, String value, ReceiptFonts fonts, boolean rtl) {
        PdfPCell cell = new PdfPCell();
        cell.setPadding(6f);
        cell.setBorderColor(new BaseColor(226, 232, 240));
        setRunDirection(cell, rtl);
        Paragraph labelLine = new Paragraph(label, receiptFont(fonts, true, 9, A4_MUTED));
        Paragraph valueLine = new Paragraph(value, receiptFont(fonts, false, 10, A4_DARK));
        labelLine.setAlignment(rtl ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
        valueLine.setAlignment(rtl ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
        cell.addElement(labelLine);
        cell.addElement(valueLine);
        table.addCell(cell);
    }

    private void addReceiptTotalRow(
            PdfPTable table,
            String label,
            String value,
            ReceiptFonts fonts,
            boolean rtl,
            boolean valueRtl,
            boolean strong
    ) {
        PdfPCell labelCell = new PdfPCell(new Phrase(label, receiptFont(fonts, true, strong ? 9 : 8, strong ? A4_DARK : A4_MUTED)));
        PdfPCell valueCell = new PdfPCell(new Phrase(value, receiptFont(fonts, true, strong ? 10 : 8, A4_DARK)));
        labelCell.setRunDirection(rtl ? PdfWriter.RUN_DIRECTION_RTL : PdfWriter.RUN_DIRECTION_LTR);
        valueCell.setRunDirection(valueRtl ? PdfWriter.RUN_DIRECTION_RTL : PdfWriter.RUN_DIRECTION_LTR);
        labelCell.setHorizontalAlignment(rtl ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
        valueCell.setHorizontalAlignment(rtl && !valueRtl ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT);
        labelCell.setPadding(5f);
        valueCell.setPadding(5f);
        labelCell.setBorderColor(new BaseColor(226, 232, 240));
        valueCell.setBorderColor(new BaseColor(226, 232, 240));
        table.addCell(labelCell);
        table.addCell(valueCell);
    }

    private void setRunDirection(PdfPTable table, boolean rtl) {
        table.setRunDirection(rtl ? PdfWriter.RUN_DIRECTION_RTL : PdfWriter.RUN_DIRECTION_LTR);
    }

    private void setRunDirection(PdfPCell cell, boolean rtl) {
        cell.setRunDirection(rtl ? PdfWriter.RUN_DIRECTION_RTL : PdfWriter.RUN_DIRECTION_LTR);
    }

    private void addA4InvoiceHeader(
            Document document,
            Facture facture,
            InvoicePdfTheme theme,
            String receiptReference
    ) throws Exception {
        Font brandFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15, BaseColor.WHITE);
        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 23, BaseColor.WHITE);
        Font metaFont = FontFactory.getFont(FontFactory.HELVETICA, 9, new BaseColor(226, 232, 240));
        Font badgeFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, BaseColor.WHITE);

        PdfPTable header = new PdfPTable(new float[]{2.5f, 2.1f});
        header.setWidthPercentage(100);
        header.setSpacingAfter(10f);

        PdfPCell left = new PdfPCell();
        left.setBorder(Rectangle.NO_BORDER);
        left.setBackgroundColor(theme.headerColor());
        left.setPadding(14f);
        left.addElement(new Paragraph("Stock Manager Pro", brandFont));
        left.addElement(new Paragraph(theme.title(), titleFont));
        left.addElement(new Paragraph(theme.flowLabel(), badgeFont));

        PdfPCell right = new PdfPCell();
        right.setBorder(Rectangle.NO_BORDER);
        right.setBackgroundColor(theme.headerColor());
        right.setPadding(14f);
        addRightAligned(right, "Numero: " + safe(facture.getNumeroFacture()), badgeFont);
        addRightAligned(right, "Date: " + safeDate(facture.getDateEmission()), metaFont);
        addRightAligned(right, partnerLabel(facture) + ": " + partnerValue(facture), metaFont);
        addRightAligned(right, "Reference: " + safe(receiptReference), metaFont);

        header.addCell(left);
        header.addCell(right);
        document.add(header);
    }

    private void addRightAligned(PdfPCell cell, String value, Font font) {
        Paragraph paragraph = new Paragraph(safe(value), font);
        paragraph.setAlignment(Element.ALIGN_RIGHT);
        cell.addElement(paragraph);
    }

    private PdfPTable createA4InvoiceInfoCards(Facture facture, InvoicePdfTheme theme) {
        PdfPTable table = new PdfPTable(4);
        table.setWidthPercentage(100);
        table.setSpacingBefore(2f);
        table.setSpacingAfter(8f);

        addInfoCard(table, "Type", theme.title());
        addInfoCard(table, "Flux stock", theme.stockDirection());
        addInfoCard(table, "Fiscalite", taxLabel(facture));
        addInfoCard(table, "Statut", safe(facture.getStatut() != null ? facture.getStatut().name() : null));
        return table;
    }

    private PdfPTable createA4InvoiceLinesTable(Facture facture, InvoicePdfTheme theme) {
        List<LigneFacture> lignes = facture != null && facture.getLignes() != null ? facture.getLignes() : List.of();
        PdfPTable table = new PdfPTable(new float[]{3.6f, 1.25f, 1f, 1.25f, 1.35f});
        table.setWidthPercentage(100);
        table.setSpacingBefore(3f);
        table.setSpacingAfter(6f);

        addInvoiceHeader(table, "Designation", theme);
        addInvoiceHeader(table, "Unite", theme);
        addInvoiceHeader(table, "Quantite", theme);
        addInvoiceHeader(table, "Prix unitaire", theme);
        addInvoiceHeader(table, "Total ligne", theme);

        for (LigneFacture line : lignes) {
            table.addCell(buildA4DesignationCell(line, facture));
            table.addCell(buildSimpleCell(formatInvoiceUnit(line != null ? line.getUnite() : null), Element.ALIGN_LEFT));
            table.addCell(buildSimpleCell(line == null || line.getQuantite() == null ? "0" : String.valueOf(line.getQuantite()), Element.ALIGN_RIGHT));
            table.addCell(buildSimpleCell(companyConfigService.formatCurrency(line != null ? line.getPrixUnitaire() : null), Element.ALIGN_RIGHT));
            table.addCell(buildSimpleCell(companyConfigService.formatCurrency(line != null ? line.getSousTotal() : null), Element.ALIGN_RIGHT));
        }

        return table;
    }

    private void addInvoiceHeader(PdfPTable table, String text, InvoicePdfTheme theme) {
        Font font = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, BaseColor.WHITE);
        PdfPCell cell = new PdfPCell(new Phrase(safe(text).toUpperCase(), font));
        cell.setPadding(7f);
        cell.setBackgroundColor(theme.accentColor());
        cell.setBorderColor(theme.accentColor());
        table.addCell(cell);
    }

    private PdfPCell buildA4DesignationCell(LigneFacture line, Facture facture) {
        Font nameFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, A4_DARK);
        Font detailFont = FontFactory.getFont(FontFactory.HELVETICA, 7, A4_MUTED);

        PdfPCell cell = new PdfPCell();
        cell.setPadding(6f);
        cell.setBorderColor(new BaseColor(226, 232, 240));
        cell.addElement(new Paragraph(safe(line != null ? line.getNomProduit() : null), nameFont));

        if (line != null && line.getLocalisation() != null && !line.getLocalisation().isBlank()) {
            cell.addElement(new Paragraph("Emplacement: " + locationLabel(line.getLocalisation()), detailFont));
        }

        if (facture != null && TypeFacture.VENTE.equals(facture.getType())) {
            String sourcePurchaseInvoiceId = line != null && line.getSourcePurchaseInvoiceId() != null
                    ? line.getSourcePurchaseInvoiceId().trim()
                    : safe(invoiceTraceabilityService.resolveSourcePurchaseInvoiceId(line));
            if (!sourcePurchaseInvoiceId.isBlank()) {
                cell.addElement(new Paragraph("sourcePurchaseInvoiceId=" + sourcePurchaseInvoiceId, detailFont));
            }
        }

        return cell;
    }

    private PdfPTable createA4InvoiceFooter(
            Facture facture,
            ExportContext context,
            InvoicePdfTheme theme,
            EnterpriseSignatureConfigJpa signatureConfig,
            Font normalFont
    ) {
        PdfPTable footer = new PdfPTable(new float[]{1.2f, 1.4f, 1.4f});
        footer.setWidthPercentage(100);
        footer.setSpacingBefore(6f);
        footer.setSpacingAfter(6f);

        footer.addCell(buildQrFooterCell(facture, context, theme, normalFont));
        footer.addCell(buildStampFooterCell(facture, signatureConfig, normalFont));
        footer.addCell(buildTotalsFooterCell(facture, normalFont));

        return footer;
    }

    private PdfPCell buildQrFooterCell(Facture facture, ExportContext context, InvoicePdfTheme theme, Font normalFont) {
        PdfPCell cell = new PdfPCell();
        cell.setPadding(8f);
        cell.setBorderColor(A4_BORDER);
        cell.setBackgroundColor(A4_SOFT);
        cell.addElement(new Paragraph("QR validation", FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, A4_DARK)));

        try {
            String payload = buildInvoiceQrPayload(context, facture, theme);
            BarcodeQRCode barcodeQRCode = new BarcodeQRCode(payload, RECEIPT_QR_MATRIX_SIZE, RECEIPT_QR_MATRIX_SIZE, null);
            Image qrImage = barcodeQRCode.getImage();
            qrImage.scaleToFit(82f, 82f);
            qrImage.setAlignment(Image.ALIGN_CENTER);
            cell.addElement(qrImage);
        } catch (Exception ex) {
            cell.addElement(new Paragraph("QR indisponible.", normalFont));
        }
        return cell;
    }

    private PdfPCell buildStampFooterCell(Facture facture, EnterpriseSignatureConfigJpa signatureConfig, Font normalFont) {
        PdfPCell cell = new PdfPCell();
        cell.setPadding(8f);
        cell.setBorderColor(A4_BORDER);
        cell.addElement(new Paragraph("Cachet numerique", FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, A4_DARK)));
        if (!hasStampImage(signatureConfig)) {
            cell.addElement(new Paragraph("Cachet image non configure.", FontFactory.getFont(FontFactory.HELVETICA, 8, A4_MUTED)));
        }
        addStampImageIfConfigured(cell, signatureConfig, normalFont);
        addSignerInfoIfConfigured(cell, signatureConfig, normalFont);
        addDigitalSignatureSummary(cell, facture);
        return cell;
    }

    private PdfPCell buildTotalsFooterCell(Facture facture, Font normalFont) {
        PdfPCell cell = new PdfPCell();
        cell.setPadding(8f);
        cell.setBorderColor(A4_BORDER);
        cell.addElement(new Paragraph("Totaux", FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, A4_DARK)));

        PdfPTable totals = new PdfPTable(new float[]{1.2f, 1f});
        totals.setWidthPercentage(100);
        addTotalRow(totals, "Total HT", companyConfigService.formatCurrency(facture.getMontantHT()), normalFont, false);
        addTotalRow(totals, "TVA", companyConfigService.formatCurrency(facture.getTva()), normalFont, false);
        addTotalRow(totals, "Total general", companyConfigService.formatCurrency(facture.getMontantTTC()), normalFont, false);
        if (facture.getRemiseGlobale() != null && facture.getRemiseGlobale().signum() > 0) {
            addTotalRow(totals, "Remise globale", companyConfigService.formatCurrency(facture.getRemiseGlobale()), normalFont, false);
        }
        addTotalRow(totals, "Net a payer", companyConfigService.formatCurrency(facture.netAEncaisser()), normalFont, true);
        addTotalRow(totals, "Deja paye", companyConfigService.formatCurrency(facture.getMontantPaye()), normalFont, false);
        addTotalRow(totals, "Reste a payer", companyConfigService.formatCurrency(facture.getResteAPayer()), normalFont, false);
        cell.addElement(totals);

        return cell;
    }

    private void addTotalRow(PdfPTable table, String label, String value, Font normalFont, boolean strong) {
        Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, strong ? 9 : 8, strong ? A4_DARK : A4_MUTED);
        Font valueFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, strong ? 10 : 8, A4_DARK);
        PdfPCell labelCell = new PdfPCell(new Phrase(safe(label), labelFont));
        PdfPCell valueCell = new PdfPCell(new Phrase(safe(value), valueFont));
        labelCell.setPadding(5f);
        valueCell.setPadding(5f);
        labelCell.setBorderColor(new BaseColor(226, 232, 240));
        valueCell.setBorderColor(new BaseColor(226, 232, 240));
        valueCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        table.addCell(labelCell);
        table.addCell(valueCell);
    }

    private void addUnifiedInvoiceHeader(Document document, Facture facture) throws Exception {
        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 24, BaseColor.WHITE);
        Font mutedWhiteFont = FontFactory.getFont(FontFactory.HELVETICA, 9, new BaseColor(203, 213, 225));
        Font numberFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, BaseColor.WHITE);
        Font statusFont = FontFactory.getFont(FontFactory.HELVETICA, 10, BaseColor.WHITE);

        PdfPTable header = new PdfPTable(new float[]{3.1f, 2f});
        header.setWidthPercentage(100);
        header.setSpacingAfter(10f);

        PdfPCell left = new PdfPCell();
        left.setBackgroundColor(A4_DARK);
        left.setBorder(Rectangle.NO_BORDER);
        left.setPadding(12f);
        left.addElement(new Paragraph("Facture", titleFont));
        left.addElement(new Paragraph("Document genere depuis MyStocky", mutedWhiteFont));
        left.addElement(new Paragraph(flowLabel(facture), statusFont));

        PdfPCell right = new PdfPCell();
        right.setBackgroundColor(A4_DARK);
        right.setBorder(Rectangle.NO_BORDER);
        right.setPadding(12f);
        Paragraph number = new Paragraph(safe(facture.getNumeroFacture()), numberFont);
        number.setAlignment(Element.ALIGN_RIGHT);
        Paragraph date = new Paragraph(safeDate(facture.getDateEmission()), statusFont);
        date.setAlignment(Element.ALIGN_RIGHT);
        Paragraph status = new Paragraph(safe(facture.getStatut() != null ? facture.getStatut().name() : null), statusFont);
        status.setAlignment(Element.ALIGN_RIGHT);
        right.addElement(number);
        right.addElement(date);
        right.addElement(status);

        header.addCell(left);
        header.addCell(right);
        document.add(header);
    }

    private PdfPTable createUnifiedInfoCards(Facture facture, String receiptReference) throws Exception {
        PdfPTable table = new PdfPTable(4);
        table.setWidthPercentage(100);
        table.setSpacingBefore(2f);
        table.setSpacingAfter(8f);

        addInfoCard(table, partnerLabel(facture), partnerValue(facture));
        addInfoCard(table, "Fiscalite", taxLabel(facture));
        addInfoCard(table, "Lignes", String.valueOf(facture.getLignes() == null ? 0 : facture.getLignes().size()));
        addInfoCard(table, "Reference recu", receiptReference);
        return table;
    }

    private void addInfoCard(PdfPTable table, String label, String value) {
        Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, A4_MUTED);
        Font valueFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, A4_DARK);

        PdfPCell cell = new PdfPCell();
        cell.setPadding(8f);
        cell.setBorderColor(A4_BORDER);
        cell.setBackgroundColor(A4_SOFT);
        cell.addElement(new Paragraph(safe(label).toUpperCase(), labelFont));
        cell.addElement(new Paragraph(safe(value), valueFont));
        table.addCell(cell);
    }

    private void addMetaRow(PdfPTable table, String label, String value, Font normalFont) {
        Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9);
        PdfPCell labelCell = new PdfPCell(new Phrase(safe(label), labelFont));
        labelCell.setBorderColor(new BaseColor(226, 232, 240));
        labelCell.setPadding(6f);
        labelCell.setBackgroundColor(new BaseColor(248, 250, 252));

        PdfPCell valueCell = new PdfPCell(new Phrase(safe(value), normalFont));
        valueCell.setBorderColor(new BaseColor(226, 232, 240));
        valueCell.setPadding(6f);

        table.addCell(labelCell);
        table.addCell(valueCell);
    }

    private PdfPTable createReceiptSummaryTable(Facture facture, Font normalFont) {
        PdfPTable table = new PdfPTable(new float[]{1f, 1f, 1f, 1f, 1f});
        table.setWidthPercentage(90);
        table.setHorizontalAlignment(Element.ALIGN_RIGHT);
        table.setSpacingBefore(3f);
        table.setSpacingAfter(6f);

        addSummaryCell(table, "Montant HT", companyConfigService.formatCurrency(facture.getMontantHT()), normalFont);
        addSummaryCell(table, "TVA", companyConfigService.formatCurrency(facture.getTva()), normalFont);
        addSummaryCell(table, "Montant TTC", companyConfigService.formatCurrency(facture.getMontantTTC()), normalFont);
        addSummaryCell(table, "Remise", companyConfigService.formatCurrency(facture.getRemiseGlobale()), normalFont);
        addSummaryCell(table, "Net a payer", companyConfigService.formatCurrency(facture.netAEncaisser()), normalFont);

        return table;
    }

    private void addSignatureBlock(
            Document document,
            Font normalFont,
            EnterpriseSignatureConfigJpa signatureConfig
    ) throws Exception {
        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9);

        boolean signatureEnabled = signatureConfig != null && Boolean.TRUE.equals(signatureConfig.getEnabled());
        boolean hasStamp = signatureConfig != null
                && signatureConfig.getStampImageBase64() != null
                && !signatureConfig.getStampImageBase64().isBlank();

        if (!signatureEnabled || !hasStamp) {
            return;
        }

        PdfPTable signatureTable = new PdfPTable(1);
        signatureTable.setWidthPercentage(100);
        signatureTable.setSpacingBefore(6f);
        signatureTable.setSpacingAfter(4f);

        PdfPCell signatureCell = new PdfPCell();
        signatureCell.setBorderColor(new BaseColor(203, 213, 225));
        signatureCell.setPadding(8f);
        signatureCell.addElement(new Paragraph("Cachet entreprise", titleFont));
        addStampImageIfConfigured(signatureCell, signatureConfig, normalFont);
        addSignerInfoIfConfigured(signatureCell, signatureConfig, normalFont);

        signatureTable.addCell(signatureCell);
        document.add(signatureTable);
    }

    private void addSignerInfoIfConfigured(
            PdfPCell signatureCell,
            EnterpriseSignatureConfigJpa signatureConfig,
            Font normalFont
    ) {
        String signerName = signatureConfig == null ? null : signatureConfig.getSignerName();
        String signerRole = signatureConfig == null ? null : signatureConfig.getSignerRole();
        String normalizedName = signerName == null ? "" : signerName.trim();
        String normalizedRole = signerRole == null ? "" : signerRole.trim();

        if (normalizedName.isBlank() && normalizedRole.isBlank()) {
            return;
        }

        String label = normalizedName;
        if (!normalizedRole.isBlank()) {
            label = label.isBlank() ? normalizedRole : label + " - " + normalizedRole;
        }
        signatureCell.addElement(new Paragraph(label, normalFont));
    }

    private void addDigitalSignatureSummary(PdfPCell signatureCell, Facture facture) {
        Font metaFont = FontFactory.getFont(FontFactory.HELVETICA, 7, A4_MUTED);
        EInvoiceSignatureData signatureData = facture == null ? null : facture.getEInvoiceSignatureData();
        String reference = firstNonBlank(
                signatureData != null ? signatureData.getSignatureValue() : null,
                signatureData != null ? signatureData.getPayloadHash() : null,
                signatureData != null ? signatureData.getDocumentHash() : null,
                facture != null ? facture.getId() : null
        );

        if (reference.isBlank()) {
            signatureCell.addElement(new Paragraph("Signature systeme: non disponible", metaFont));
            return;
        }

        signatureCell.addElement(new Paragraph("Signature systeme: " + abbreviate(reference, 18), metaFont));
        if (signatureData != null && signatureData.getSignedAt() != null) {
            signatureCell.addElement(new Paragraph("Signe le: " + formatDateTime(signatureData.getSignedAt()), metaFont));
        }
    }

    private boolean hasStampImage(EnterpriseSignatureConfigJpa signatureConfig) {
        return signatureConfig != null
                && signatureConfig.getStampImageBase64() != null
                && !signatureConfig.getStampImageBase64().isBlank();
    }

    private void addStampImageIfConfigured(
            PdfPCell signatureCell,
            EnterpriseSignatureConfigJpa signatureConfig,
            Font normalFont
    ) {
        if (signatureConfig == null || signatureConfig.getStampImageBase64() == null || signatureConfig.getStampImageBase64().isBlank()) {
            return;
        }

        try {
            byte[] imageBytes = decodeBase64Image(signatureConfig.getStampImageBase64());
            Image stamp = Image.getInstance(imageBytes);
            int targetWidth = normalizeStampWidth(signatureConfig.getStampRenderWidthPx());
            stamp.scaleToFit(targetWidth, targetWidth);
            stamp.setSpacingBefore(4f);
            stamp.setSpacingAfter(2f);
            signatureCell.addElement(stamp);
        } catch (Exception ex) {
            signatureCell.addElement(new Paragraph("Cachet image invalide (base64 non exploitable).", normalFont));
        }
    }

    private byte[] decodeBase64Image(String raw) {
        String value = raw == null ? "" : raw.trim();
        int marker = value.indexOf(",");
        if (value.startsWith("data:") && marker > 0) {
            value = value.substring(marker + 1);
        }
        return Base64.getDecoder().decode(value);
    }

    private int normalizeStampWidth(Integer width) {
        int safe = width == null ? 110 : width;
        return Math.max(60, Math.min(220, safe));
    }

    private String blankToDefault(String value, String fallback) {
        if (value == null) {
            return fallback;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? fallback : trimmed;
    }

    private void addSummaryCell(PdfPTable table, String label, String value, Font normalFont) {
        Paragraph labelParagraph = new Paragraph(safe(label), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9));
        Paragraph valueParagraph = new Paragraph(safe(value), normalFont);

        PdfPCell cell = new PdfPCell();
        cell.setPadding(8f);
        cell.setBorderColor(A4_BORDER);
        cell.setBackgroundColor(A4_SOFT);
        cell.addElement(labelParagraph);
        cell.addElement(valueParagraph);

        table.addCell(cell);
    }

    private void addBackendCalculationNote(Document document, Font normalFont) throws Exception {
        Font noteFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, A4_SUCCESS);
        PdfPTable noteTable = new PdfPTable(1);
        noteTable.setWidthPercentage(100);
        noteTable.setSpacingBefore(6f);

        PdfPCell cell = new PdfPCell();
        cell.setPadding(8f);
        cell.setBorderColor(new BaseColor(187, 247, 208));
        cell.setBackgroundColor(A4_SUCCESS_SOFT);
        cell.addElement(new Paragraph(
                "Calcul final backend: HT/TVA/TTC, stock et paiements derives de la meme source.",
                noteFont
        ));
        noteTable.addCell(cell);
        document.add(noteTable);
    }

    private EnterpriseSignatureConfigJpa resolveSignatureConfig() {
        UiConfigJpa uiConfig = uiConfigService.getOrCreateDefault();
        if (uiConfig == null || uiConfig.getEnterpriseSignature() == null) {
            return EnterpriseSignatureConfigJpa.defaults();
        }
        return uiConfig.getEnterpriseSignature();
    }

    private void addReceiptQrCode(
            Document document,
            String qrPayload,
            ReceiptLabels labels,
            ReceiptFonts fonts,
            boolean rtl
    ) throws Exception {
        try {
            addReceiptParagraph(document, labels.qrValidation(), receiptFont(fonts, true, 10, A4_DARK), Element.ALIGN_CENTER, rtl);

            BarcodeQRCode barcodeQRCode = new BarcodeQRCode(qrPayload, RECEIPT_QR_MATRIX_SIZE, RECEIPT_QR_MATRIX_SIZE, null);
            Image qrImage = barcodeQRCode.getImage();
            qrImage.scaleToFit(RECEIPT_QR_RENDER_SIZE, RECEIPT_QR_RENDER_SIZE);
            qrImage.setAlignment(Image.ALIGN_CENTER);
            document.add(qrImage);

            addReceiptParagraph(document, labels.qrHint(), receiptFont(fonts, false, 10, A4_DARK), Element.ALIGN_CENTER, rtl);
        } catch (Exception ex) {
            addReceiptParagraph(document, labels.qrUnavailable(), receiptFont(fonts, false, 10, A4_DARK), Element.ALIGN_CENTER, rtl);
        }
    }

    private String buildReceiptQrPayload(ExportContext context, Facture facture, String receiptReference) {
        String paymentDate = formatDateTime(facture.getDatePaiement());
        String generatedAt = formatDateTime(context.getGeneratedAt());
        String paymentMode = safe(facture.getModePaiement() != null ? facture.getModePaiement().name() : null);

        return "app=" + safe(context.getApplicationName())
                + ";receiptReference=" + receiptReference
                + ";factureId=" + safe(facture.getId())
                + ";numeroFacture=" + safe(facture.getNumeroFacture())
                + ";partnerLabel=" + partnerLabel(facture)
                + ";partner=" + partnerValue(facture)
                + ";montantTTC=" + money(facture.getMontantTTC())
                + ";modePaiement=" + paymentMode
                + ";datePaiement=" + paymentDate
                + ";generatedAt=" + generatedAt;
    }

    private String buildInvoiceQrPayload(ExportContext context, Facture facture, InvoicePdfTheme theme) {
        LocalDateTime timestamp = context != null && context.getGeneratedAt() != null
                ? context.getGeneratedAt()
                : LocalDateTime.now();
        return invoiceQrGeneratorService.buildValidationPayload(facture, theme.qrType(), timestamp);
    }

    private InvoicePdfTheme resolveInvoiceTheme(Facture facture) {
        return new InvoicePdfTheme(
                "FACTURE DE VENTE",
                "Sortie de stock (OUT)",
                "OUT",
                "SALE",
                A4_SALE_HEADER,
                A4_SALE_ACCENT
        );
    }

    private String formatInvoiceUnit(String unit) {
        if (unit == null || unit.isBlank()) {
            return "-";
        }
        return UnitCode.getDisplayLabel(UnitNormalizer.normalize(unit));
    }

    private record InvoicePdfTheme(
            String title,
            String flowLabel,
            String stockDirection,
            String qrType,
            BaseColor headerColor,
            BaseColor accentColor
    ) {
    }

    private record ReceiptFonts(BaseFont regular, BaseFont bold) {
    }

    private enum ReportKind {
        PRODUCT,
        INVOICE,
        AUDIT
    }

    private record ReportProfile(
            String title,
            String subtitle,
            String narrative,
            BaseColor accentColor,
            ReportKind kind
    ) {
    }

    private record ReportMetric(
            String label,
            String value,
            String note,
            boolean highlight
    ) {
    }

    private String partnerLabel(Facture facture) {
        return "Client";
    }

    private String partnerValue(Facture facture) {
        if (facture == null) {
            return "-";
        }

        return firstNonBlank(
                partyName(facture.getAcheteur()),
                safe(facture.getFournisseur()),
                "Client comptoir"
        );
    }

    private String partyName(FactureParty party) {
        return party == null ? "" : safe(party.getNom()).trim();
    }

    private String firstNonBlank(String... values) {
        if (values == null) {
            return "";
        }
        for (String value : values) {
            String normalized = safe(value).trim();
            if (!normalized.isBlank()) {
                return normalized;
            }
        }
        return "";
    }

    private String abbreviate(String value, int maxLength) {
        String normalized = safe(value).trim();
        if (normalized.length() <= maxLength) {
            return normalized;
        }
        return normalized.substring(0, Math.max(0, maxLength)) + "...";
    }

    private String buildReceiptReference(Facture facture) {
        String safeInvoiceNumber = safe(facture.getNumeroFacture()).replaceAll("[^A-Za-z0-9_-]", "");
        if (safeInvoiceNumber.isBlank()) {
            safeInvoiceNumber = "facture";
        }

        String timestampPart = facture.getDatePaiement() != null
                ? facture.getDatePaiement().format(RECEIPT_REFERENCE_TIME_FORMATTER)
                : "000000000000";

        String idPart = safe(facture.getId());
        if (idPart.length() > 8) {
            idPart = idPart.substring(0, 8);
        }

        return "RCPT-" + safeInvoiceNumber + "-" + timestampPart + (idPart.isBlank() ? "" : "-" + idPart);
    }

    private void addAnalyticalReport(
            Document document,
            ExportContext context,
            Font sectionFont,
            Font normalFont
    ) throws Exception {
        ReportProfile profile = resolveReportProfile(context);

        addReportCoverHeader(document, context, profile);
        document.add(createReportNarrativeBox(context, profile, normalFont));
        document.add(new Paragraph(" "));
        document.add(createReportKpiTable(context, profile));
        document.add(new Paragraph(" "));
        document.add(createReportBarChart(context, profile));
        document.add(new Paragraph(" "));
        addReportInsights(document, context, profile, normalFont);
        document.add(new Paragraph(" "));
        document.add(new LineSeparator());
        document.add(new Paragraph(" "));

        if (context.getFactures() != null && !context.getFactures().isEmpty()) {
            document.add(new Paragraph("Detail factures", sectionFont));
            document.add(new Paragraph("Liste synthetique des factures incluses dans la periode analysee.", normalFont));
            document.add(new Paragraph(" "));
            document.add(createFactureTable(context.getFactures()));
        }

        if (context.getProduits() != null && !context.getProduits().isEmpty()) {
            document.add(new Paragraph("Detail produits", sectionFont));
            document.add(new Paragraph("Lecture stock, prix et statut produit pour audit operationnel.", normalFont));
            document.add(new Paragraph(" "));
            document.add(createProduitTable(context.getProduits()));
        }

        if (context.getAudits() != null && !context.getAudits().isEmpty()) {
            document.add(new Paragraph("Detail audit", sectionFont));
            document.add(new Paragraph("Journal des actions recentes pour controle et tracabilite.", normalFont));
            document.add(new Paragraph(" "));
            document.add(createAuditTable(context.getAudits()));
        }
    }

    private void addReportCoverHeader(Document document, ExportContext context, ReportProfile profile) throws Exception {
        Font brandFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14, BaseColor.WHITE);
        Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 22, BaseColor.WHITE);
        Font metaFont = FontFactory.getFont(FontFactory.HELVETICA, 9, new BaseColor(226, 232, 240));

        PdfPTable header = new PdfPTable(new float[]{2.4f, 1.3f});
        header.setWidthPercentage(100);
        header.setSpacingAfter(10f);

        PdfPCell left = new PdfPCell();
        left.setBorder(Rectangle.NO_BORDER);
        left.setBackgroundColor(profile.accentColor());
        left.setPadding(14f);
        left.addElement(new Paragraph("Stock Manager Pro", brandFont));
        left.addElement(new Paragraph(profile.title(), titleFont));
        left.addElement(new Paragraph(profile.subtitle(), metaFont));

        PdfPCell right = new PdfPCell();
        right.setBorder(Rectangle.NO_BORDER);
        right.setBackgroundColor(profile.accentColor());
        right.setPadding(14f);
        addRightAligned(right, "Rapport: " + safe(context.getTitre()), metaFont);
        addRightAligned(right, "Genere le: " + formatDateTime(context.getGeneratedAt()), metaFont);
        addRightAligned(right, "Source: backend SMP", metaFont);

        header.addCell(left);
        header.addCell(right);
        document.add(header);
    }

    private PdfPTable createReportNarrativeBox(ExportContext context, ReportProfile profile, Font normalFont) {
        PdfPTable box = new PdfPTable(1);
        box.setWidthPercentage(100);
        PdfPCell cell = new PdfPCell();
        cell.setPadding(10f);
        cell.setBorderColor(A4_BORDER);
        cell.setBackgroundColor(A4_SOFT);
        cell.addElement(new Paragraph(profile.narrative(), FontFactory.getFont(FontFactory.HELVETICA, 10, A4_DARK)));
        cell.addElement(new Paragraph(buildReportDecisionText(context, profile), normalFont));
        box.addCell(cell);
        return box;
    }

    private PdfPTable createReportKpiTable(ExportContext context, ReportProfile profile) {
        List<ReportMetric> metrics = buildReportMetrics(context, profile);
        PdfPTable table = new PdfPTable(metrics.size());
        table.setWidthPercentage(100);
        table.setSpacingBefore(4f);
        table.setSpacingAfter(8f);
        for (ReportMetric metric : metrics) {
            PdfPCell cell = new PdfPCell();
            cell.setPadding(8f);
            cell.setBorderColor(A4_BORDER);
            cell.setBackgroundColor(metric.highlight() ? A4_SUCCESS_SOFT : A4_SOFT);
            cell.addElement(new Paragraph(metric.label(), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, A4_MUTED)));
            cell.addElement(new Paragraph(metric.value(), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, metric.highlight() ? A4_SUCCESS : A4_DARK)));
            cell.addElement(new Paragraph(metric.note(), FontFactory.getFont(FontFactory.HELVETICA, 7, A4_MUTED)));
            table.addCell(cell);
        }
        return table;
    }

    private PdfPTable createReportBarChart(ExportContext context, ReportProfile profile) {
        Map<String, Integer> series = buildReportSeries(context, profile);
        PdfPTable table = new PdfPTable(new float[]{1.2f, 3.8f, 0.6f});
        table.setWidthPercentage(100);
        table.setSpacingBefore(4f);
        table.setSpacingAfter(8f);

        addReportHeader(table, "Indicateur", profile);
        addReportHeader(table, "Lecture visuelle", profile);
        addReportHeader(table, "Total", profile);

        int max = series.values().stream().mapToInt(Integer::intValue).max().orElse(1);
        for (Map.Entry<String, Integer> entry : series.entrySet()) {
            table.addCell(buildSimpleCell(entry.getKey(), Element.ALIGN_LEFT));
            table.addCell(buildBarCell(entry.getValue(), max, profile));
            table.addCell(buildSimpleCell(String.valueOf(entry.getValue()), Element.ALIGN_RIGHT));
        }
        return table;
    }

    private void addReportInsights(Document document, ExportContext context, ReportProfile profile, Font normalFont) throws Exception {
        document.add(new Paragraph("Points de lecture metier", FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, A4_DARK)));
        for (String insight : buildReportInsights(context, profile)) {
            document.add(new Paragraph("- " + insight, normalFont));
        }
    }

    private void addReportHeader(PdfPTable table, String text, ReportProfile profile) {
        Font font = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, BaseColor.WHITE);
        PdfPCell cell = new PdfPCell(new Phrase(safe(text).toUpperCase(), font));
        cell.setPadding(6f);
        cell.setBackgroundColor(profile.accentColor());
        cell.setBorderColor(profile.accentColor());
        table.addCell(cell);
    }

    private PdfPCell buildBarCell(int value, int max, ReportProfile profile) {
        int units = max <= 0 ? 0 : Math.max(1, Math.round((value * 24f) / max));
        String bar = "#".repeat(units);
        PdfPCell cell = new PdfPCell(new Phrase(bar, FontFactory.getFont(FontFactory.COURIER_BOLD, 8, profile.accentColor())));
        cell.setPadding(6f);
        cell.setBorderColor(new BaseColor(226, 232, 240));
        cell.setBackgroundColor(A4_SOFT);
        return cell;
    }

    private ReportProfile resolveReportProfile(ExportContext context) {
        if (context.getProduits() != null) {
            return new ReportProfile(
                    "Rapport stock",
                    "Etat produit, valeur commerciale et alertes de disponibilite.",
                    "Ce rapport aide a prioriser les actions stock: produits actifs, ruptures, faibles quantites et valeur commerciale estimee.",
                    new BaseColor(15, 118, 110),
                    ReportKind.PRODUCT
            );
        }
        if (context.getAudits() != null) {
            return new ReportProfile(
                    "Rapport audit",
                    "Controle des actions et tracabilite operationnelle.",
                    "Ce rapport met en evidence le volume d'actions, les statuts et les utilisateurs impliques pour faciliter le controle interne.",
                    new BaseColor(79, 70, 229),
                    ReportKind.AUDIT
            );
        }
        return new ReportProfile(
                "Rapport factures",
                "Synthese financiere, statuts et reste a encaisser.",
                "Ce rapport resume les factures, les montants TTC, les paiements et les restes a encaisser pour une lecture decisionnelle rapide.",
                new BaseColor(4, 120, 87),
                ReportKind.INVOICE
        );
    }

    private List<ReportMetric> buildReportMetrics(ExportContext context, ReportProfile profile) {
        if (profile.kind() == ReportKind.PRODUCT) {
            List<ProductJpa> produits = context.getProduits() == null ? List.of() : context.getProduits();
            long active = produits.stream().filter(p -> Boolean.TRUE.equals(p.getActif())).count();
            long rupture = produits.stream().filter(p -> totalStock(p).compareTo(BigDecimal.ZERO) <= 0).count();
            BigDecimal stockValue = produits.stream()
                    .map(p -> resolveSalePrice(p).multiply(totalStock(p)))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            return List.of(
                    new ReportMetric("Produits", String.valueOf(produits.size()), "lignes exportees", true),
                    new ReportMetric("Actifs", String.valueOf(active), "exploitables", false),
                    new ReportMetric("Rupture", String.valueOf(rupture), "stock nul", rupture == 0),
                    new ReportMetric("Estimation valeur commerciale", companyConfigService.formatCurrency(stockValue), "valeur du stock au prix de vente", true)
            );
        }

        if (profile.kind() == ReportKind.AUDIT) {
            List<AuditLogJpa> audits = context.getAudits() == null ? List.of() : context.getAudits();
            long success = audits.stream().filter(a -> "SUCCESS".equalsIgnoreCase(safe(a.getStatus())) || "SUCCES".equalsIgnoreCase(safe(a.getStatus()))).count();
            long failed = audits.stream().filter(a -> "ERROR".equalsIgnoreCase(safe(a.getStatus())) || "FAILED".equalsIgnoreCase(safe(a.getStatus())) || "ECHEC".equalsIgnoreCase(safe(a.getStatus()))).count();
            long users = audits.stream().map(AuditLogJpa::getUserId).filter(v -> v != null && !v.isBlank()).distinct().count();
            return List.of(
                    new ReportMetric("Actions", String.valueOf(audits.size()), "evenements", true),
                    new ReportMetric("Succes", String.valueOf(success), "operations OK", true),
                    new ReportMetric("A surveiller", String.valueOf(failed), "erreurs/echecs", failed == 0),
                    new ReportMetric("Utilisateurs", String.valueOf(users), "acteurs distincts", false)
            );
        }

        List<Facture> factures = context.getFactures() == null ? List.of() : context.getFactures();
        long paid = factures.stream().filter(f -> f.getStatut() != null && "PAYEE".equalsIgnoreCase(f.getStatut().name())).count();
        BigDecimal totalTtc = factures.stream().map(f -> f.getMontantTTC() == null ? BigDecimal.ZERO : f.getMontantTTC()).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal remaining = factures.stream().map(Facture::getResteAPayer).reduce(BigDecimal.ZERO, BigDecimal::add);
        return List.of(
                new ReportMetric("Factures", String.valueOf(factures.size()), "pieces exportees", true),
                new ReportMetric("Payees", String.valueOf(paid), "soldees", paid == factures.size()),
                new ReportMetric("Total TTC", companyConfigService.formatCurrency(totalTtc), "volume facture", true),
                new ReportMetric("Reste", companyConfigService.formatCurrency(remaining), "a encaisser", remaining.compareTo(BigDecimal.ZERO) == 0)
        );
    }

    private Map<String, Integer> buildReportSeries(ExportContext context, ReportProfile profile) {
        Map<String, Integer> series = new LinkedHashMap<>();
        if (profile.kind() == ReportKind.PRODUCT) {
            List<ProductJpa> produits = context.getProduits() == null ? List.of() : context.getProduits();
            series.put("En stock", (int) produits.stream().filter(p -> "EN_STOCK".equalsIgnoreCase(safe(p.getStatut()))).count());
            series.put("En commande", (int) produits.stream().filter(p -> "EN_COMMANDE".equalsIgnoreCase(safe(p.getStatut()))).count());
            series.put("Rupture", (int) produits.stream().filter(p -> "RUPTURE".equalsIgnoreCase(safe(p.getStatut())) || totalStock(p).compareTo(BigDecimal.ZERO) <= 0).count());
            series.put("Desactives", (int) produits.stream().filter(p -> Boolean.FALSE.equals(p.getActif())).count());
            return series;
        }

        if (profile.kind() == ReportKind.AUDIT) {
            List<AuditLogJpa> audits = context.getAudits() == null ? List.of() : context.getAudits();
            audits.stream().map(a -> safe(a.getStatus()).isBlank() ? "N/A" : safe(a.getStatus()).toUpperCase())
                    .forEach(status -> series.merge(status, 1, Integer::sum));
            if (series.isEmpty()) {
                series.put("Aucune donnee", 0);
            }
            return series;
        }

        List<Facture> factures = context.getFactures() == null ? List.of() : context.getFactures();
        factures.stream().map(f -> f.getStatut() == null ? "N/A" : f.getStatut().name())
                .forEach(status -> series.merge(status, 1, Integer::sum));
        if (series.isEmpty()) {
            series.put("Aucune donnee", 0);
        }
        return series;
    }

    private List<String> buildReportInsights(ExportContext context, ReportProfile profile) {
        if (profile.kind() == ReportKind.PRODUCT) {
            List<ProductJpa> produits = context.getProduits() == null ? List.of() : context.getProduits();
            long rupture = produits.stream().filter(p -> totalStock(p).compareTo(BigDecimal.ZERO) <= 0).count();
            return List.of(
                    "Verifier les produits en rupture avant les prochaines ventes pour eviter des ecarts caisse/stock.",
                    "L'estimation de la valeur commerciale est calculee a partir du prix de vente courant et reste indicative.",
                    rupture > 0 ? rupture + " produit(s) demandent une action de reassort ou une desactivation." : "Aucune rupture detectee dans l'export courant."
            );
        }
        if (profile.kind() == ReportKind.AUDIT) {
            return List.of(
                    "Utiliser ce rapport pour identifier les actions sensibles: caisse, facture, stock et utilisateur.",
                    "Les lignes d'audit doivent etre lues chronologiquement avec le statut pour isoler les anomalies.",
                    "Exporter regulierement ce fichier pour conserver une trace hors application."
            );
        }
        return List.of(
                "Comparer le total TTC avec le reste a encaisser pour prioriser les relances et controles paiement.",
                "Les statuts partiellement payes ou valides non payes doivent etre suivis avant cloture de periode.",
                "Les montants proviennent du backend, source de verite fiscale et comptable de SMP."
        );
    }

    private String buildReportDecisionText(ExportContext context, ReportProfile profile) {
        int rowCount = 0;
        if (profile.kind() == ReportKind.PRODUCT && context.getProduits() != null) {
            rowCount = context.getProduits().size();
        } else if (profile.kind() == ReportKind.AUDIT && context.getAudits() != null) {
            rowCount = context.getAudits().size();
        } else if (context.getFactures() != null) {
            rowCount = context.getFactures().size();
        }
        return "Perimetre analyse: " + rowCount + " ligne(s). Le document combine resume executif, indicateurs, lecture visuelle et detail pour faciliter une decision rapide.";
    }

    private PdfPTable createFactureTable(List<Facture> factures) {
        PdfPTable table = new PdfPTable(5);
        table.setWidthPercentage(100);

        addHeader(table, "Numero");
        addHeader(table, "Partenaire");
        addHeader(table, "Date emission");
        addHeader(table, "Statut");
        addHeader(table, "Montant TTC");

        for (Facture f : factures) {
            table.addCell(safe(f.getNumeroFacture()));
            table.addCell(partnerValue(f));
            table.addCell(safeDate(f.getDateEmission()));
            table.addCell(safe(f.getStatut() != null ? f.getStatut().name() : null));
            table.addCell(money(f.getMontantTTC()));
        }

        return table;
    }

    private PdfPTable createProduitTable(List<ProductJpa> produits) {
        PdfPTable table = new PdfPTable(6);
        table.setWidthPercentage(100);

        addHeader(table, "SKU");
        addHeader(table, "Nom");
        addHeader(table, "Categorie");
        addHeader(table, "Prix vente");
        addHeader(table, "Stock total");
        addHeader(table, "Statut");

        for (ProductJpa p : produits) {
            table.addCell(safe(p.getSku()));
            table.addCell(safe(p.getNom()));
            table.addCell(safe(p.getCategorieId()));
            table.addCell(money(resolveSalePrice(p)));
            table.addCell(money(totalStock(p)));
            table.addCell(safe(p.getStatut()));
        }

        return table;
    }

    private PdfPTable createAuditTable(List<AuditLogJpa> audits) {
        PdfPTable table = new PdfPTable(6);
        table.setWidthPercentage(100);

        addHeader(table, "Timestamp");
        addHeader(table, "Action");
        addHeader(table, "Entite");
        addHeader(table, "User");
        addHeader(table, "Statut");
        addHeader(table, "Details");

        for (AuditLogJpa log : audits) {
            table.addCell(formatDateTime(log.getTimestamp()));
            table.addCell(safe(log.getAction()));
            table.addCell(safe(log.getEntityType()));
            table.addCell(safe(log.getUserId()));
            table.addCell(safe(log.getStatus()));
            table.addCell(safe(log.getDetails()));
        }

        return table;
    }

    private PdfPTable createReceiptLinesTable(Facture facture, ReceiptLabels labels, ReceiptFonts fonts, boolean rtl) {
        List<LigneFacture> lignes = facture != null ? facture.getLignes() : List.of();
        PdfPTable table = new PdfPTable(new float[]{3.2f, 0.9f, 1.3f, 1.4f});
        table.setWidthPercentage(100);
        table.setSpacingBefore(14f);
        table.setSpacingAfter(6f);
        setRunDirection(table, rtl);

        addReceiptHeader(table, labels.product(), fonts, rtl);
        addReceiptHeader(table, labels.quantity(), fonts, rtl);
        addReceiptHeader(table, labels.unitPrice(), fonts, rtl);
        addReceiptHeader(table, labels.lineTotal(), fonts, rtl);

        if (lignes == null) {
            return table;
        }
        for (LigneFacture line : lignes) {
            String productName = line.getNomProduit() != null && !line.getNomProduit().isBlank()
                    ? line.getNomProduit()
                    : line.getProduitId();
            table.addCell(buildReceiptCell(productName, rtl ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT, fonts, rtl));
            String quantity = line.getQuantite() == null ? "0" : BigDecimal.valueOf(line.getQuantite()).stripTrailingZeros().toPlainString();
            String quantityUnit = safe(line.getUnite());
            table.addCell(buildReceiptCell(quantity + (quantityUnit.isBlank() ? "" : " " + quantityUnit), Element.ALIGN_RIGHT, fonts, false));
            table.addCell(buildReceiptCell(companyConfigService.formatCurrency(receiptLineUnitPriceTtc(line)), Element.ALIGN_RIGHT, fonts, false));
            table.addCell(buildReceiptCell(companyConfigService.formatCurrency(receiptLineTotalTtc(line)), Element.ALIGN_RIGHT, fonts, false));
        }

        return table;
    }

    private void addReceiptHeader(PdfPTable table, String text, ReceiptFonts fonts, boolean rtl) {
        PdfPCell cell = new PdfPCell(new Phrase(text.toUpperCase(java.util.Locale.ROOT), receiptFont(fonts, true, 8, BaseColor.WHITE)));
        cell.setPadding(6f);
        cell.setBackgroundColor(A4_DARK);
        cell.setBorderColor(A4_DARK);
        setRunDirection(cell, rtl);
        table.addCell(cell);
    }

    private PdfPCell buildReceiptCell(String text, int alignment, ReceiptFonts fonts, boolean rtl) {
        PdfPCell cell = new PdfPCell(new Phrase(safe(text), receiptFont(fonts, false, 9, A4_DARK)));
        cell.setPadding(6f);
        cell.setBorderColor(new BaseColor(226, 232, 240));
        cell.setHorizontalAlignment(alignment);
        setRunDirection(cell, rtl);
        return cell;
    }

    private BigDecimal receiptLineTotalTtc(LigneFacture line) {
        if (line.getTotalTTC() != null) {
            return line.getTotalTTC();
        }
        if (line.getNetHT() != null || line.getVatAmount() != null) {
            BigDecimal netHt = line.getNetHT() != null ? line.getNetHT() : line.getSousTotal();
            return (netHt != null ? netHt : BigDecimal.ZERO)
                    .add(line.getVatAmount() != null ? line.getVatAmount() : BigDecimal.ZERO);
        }
        if (Boolean.TRUE.equals(line.getPrixTtcSaisi()) || Boolean.TRUE.equals(line.getTaxIncludedInPrice())) {
            return safeDecimal(line.getPrixUnitaire()).multiply(BigDecimal.valueOf(line.getQuantite() != null ? line.getQuantite() : 0d));
        }
        return line.getSousTotal() != null ? line.getSousTotal() : BigDecimal.ZERO;
    }

    private BigDecimal receiptLineUnitPriceTtc(LigneFacture line) {
        BigDecimal quantity = BigDecimal.valueOf(line.getQuantite() != null ? line.getQuantite() : 0d);
        if (quantity.signum() > 0 && (line.getTotalTTC() != null || line.getNetHT() != null || line.getVatAmount() != null)) {
            return receiptLineTotalTtc(line).divide(quantity, companyConfigService.getCurrencyDecimals(), RoundingMode.HALF_UP);
        }
        return line.getPrixUnitaire() != null ? line.getPrixUnitaire() : BigDecimal.ZERO;
    }

    private BigDecimal safeDecimal(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private PdfPCell buildSimpleCell(String value, int alignment) {
        PdfPCell cell = new PdfPCell(new Phrase(safe(value), FontFactory.getFont(FontFactory.HELVETICA, 9)));
        cell.setPadding(6f);
        cell.setBorderColor(new BaseColor(226, 232, 240));
        cell.setHorizontalAlignment(alignment);
        return cell;
    }

    private PdfPCell buildReceiptProductCell(LigneFacture line, Facture facture) {
        Font nameFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9);
        Font detailFont = FontFactory.getFont(FontFactory.HELVETICA, 8);

        PdfPCell cell = new PdfPCell();
        cell.setPadding(5f);
        cell.setBorderColor(new BaseColor(226, 232, 240));

        cell.addElement(new Paragraph(safe(line != null ? line.getNomProduit() : null), nameFont));

        ProductJpa produitJpa = resolveJpaForLine(line);
        if (produitJpa == null || line == null) {
            return cell;
        }

        CommercialUnitSemanticsService.LineSemantic semantic = commercialUnitSemanticsService.describeLine(
                produitJpa,
                line.getQuantite(),
                line.getUnite(),
                line.getPrixUnitaire()
        );
        if (semantic != null && semantic.equivalenceLabel() != null && !semantic.equivalenceLabel().isBlank()) {
            cell.addElement(new Paragraph("Lecture: " + semantic.equivalenceLabel(), detailFont));
            cell.addElement(new Paragraph(
                    "PU estime " + semantic.baseUnitLabel().toLowerCase() + ": " + companyConfigService.formatCurrency(semantic.baseUnitPrice()),
                    detailFont
            ));
        }

        List<String> refs = formatReferenceLabels(produitJpa, CommercialUnitSemanticsService.PricingMode.VENTE);
        if (!refs.isEmpty()) {
            cell.addElement(new Paragraph("Refs: " + String.join(" | ", refs), detailFont));
        }

        List<String> packaging = commercialUnitSemanticsService.buildConditioningSummary(produitJpa);
        if (!packaging.isEmpty()) {
            cell.addElement(new Paragraph("Conditionnement: " + String.join(" | ", packaging), detailFont));
        }

        return cell;
    }

    private ProductJpa resolveJpaForLine(LigneFacture line) {
        if (line == null || line.getProduitId() == null || line.getProduitId().isBlank()) {
            return null;
        }
        return jpaProductRepository.findById(line.getProduitId()).orElse(null);
    }

    private List<String> formatReferenceLabels(ProductJpa produit, CommercialUnitSemanticsService.PricingMode mode) {
        return commercialUnitSemanticsService.buildReferencePrices(produit, mode).stream()
                .map(item -> item.getLabel() + " " + money(item.getAmount()))
                .toList();
    }

    private void addHeader(PdfPTable table, String text) {
        Font font = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9);
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setBackgroundColor(BaseColor.LIGHT_GRAY);
        table.addCell(cell);
    }

    private void addDarkHeader(PdfPTable table, String text) {
        Font font = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, BaseColor.WHITE);
        PdfPCell cell = new PdfPCell(new Phrase(safe(text).toUpperCase(), font));
        cell.setPadding(6f);
        cell.setBackgroundColor(A4_DARK);
        cell.setBorderColor(A4_DARK);
        table.addCell(cell);
    }

    private String flowLabel(Facture facture) {
        if (facture != null && facture.getType() == TypeFacture.PAIEMENT) {
            return "Paiement";
        }
        return "Vente";
    }

    private String taxLabel(Facture facture) {
        if (facture == null) {
            return "TVA";
        }

        // S20.2-D4.4: Prefer canonical taxSummary over legacy tauxTva.
        List<ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary> summary = facture.getTaxSummary();
        if (summary != null && !summary.isEmpty()) {
            if (summary.size() == 1) {
                ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary single = summary.get(0);
                if (single.taxAmount() == null || single.taxAmount().compareTo(BigDecimal.ZERO) <= 0) {
                    return "Sans TVA";
                }
                BigDecimal percent = single.taxRate().multiply(new BigDecimal("100")).setScale(2, RoundingMode.HALF_UP);
                return single.taxCode() + " " + percent.stripTrailingZeros().toPlainString() + "%";
            }
            // Multi-tax: show count
            return "Multi-taxe (" + summary.size() + ")";
        }

        // Legacy fallback for historical invoices without taxSummary.
        BigDecimal rate = facture.getTauxTva() == null ? BigDecimal.ZERO : facture.getTauxTva();
        if (Boolean.FALSE.equals(facture.getTvaApplicable()) || rate.compareTo(BigDecimal.ZERO) <= 0) {
            return "Sans TVA";
        }

        BigDecimal percent = rate.multiply(new BigDecimal("100")).setScale(2, RoundingMode.HALF_UP);
        return "TVA " + percent.stripTrailingZeros().toPlainString() + "%";
    }

    private String locationLabel(String value) {
        return LocationDisplayHelper.toDisplayLabel(value);
    }

    private String safe(String value) {
        return value == null ? "" : value;
    }

    private String safeDate(Object value) {
        return value == null ? "" : value.toString();
    }

    private String formatDateTime(LocalDateTime value) {
        if (value == null) {
            return "";
        }
        return value.format(DATE_TIME_FORMATTER);
    }

    private String money(BigDecimal value) {
        if (value == null) {
            return "0.00";
        }
        return value.setScale(2, RoundingMode.HALF_UP).toPlainString();
    }

    private BigDecimal resolveSalePrice(ProductJpa produit) {
        return produit != null && produit.getPrixVente() != null ? produit.getPrixVente() : BigDecimal.ZERO;
    }

    private BigDecimal totalStock(ProductJpa produit) {
        if (produit == null) return BigDecimal.ZERO;
        var stock = productJsonParser.parseStock(produit);
        if (stock == null || stock.isEmpty()) return BigDecimal.ZERO;
        return stock.values().stream()
                .map(s -> s == null || s.getQuantiteActuelle() == null ? BigDecimal.ZERO : s.getQuantiteActuelle())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
