package ch.sghaier.mystocky.export.generator;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;
import ch.sghaier.mystocky.services.CompanyConfigService;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Component
public class ThermalReceiptContentFactory {
    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final CompanyConfigService companyConfigService;

    public ThermalReceiptContentFactory(CompanyConfigService companyConfigService) {
        this.companyConfigService = companyConfigService;
    }

    public ThermalReceiptContent create(Facture invoice, ReceiptLanguage language, int paperWidthMm) {
        ReceiptLabels labels = ReceiptLabels.forLanguage(language);
        boolean rtl = language == ReceiptLanguage.AR;
        List<ThermalReceiptContent.Line> lines = new ArrayList<>();
        var company = companyConfigService.getReceiptCompanyDetails();

        add(lines, company.name(), ThermalReceiptContent.Kind.TITLE, ThermalReceiptContent.Alignment.CENTER);
        addIfPresent(lines, company.address(), ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.CENTER);
        addIfPresent(lines, directionalValue(company.phone(), rtl), ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.CENTER);
        add(lines, labels.title(), ThermalReceiptContent.Kind.TITLE, ThermalReceiptContent.Alignment.CENTER);
        add(lines, "────────────────────────", ThermalReceiptContent.Kind.SEPARATOR, ThermalReceiptContent.Alignment.CENTER);
        add(lines, labels.invoiceNumber() + " : " + directionalValue(invoice.getNumeroFacture(), rtl), ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.START);
        add(lines, labels.date() + " : " + directionalValue(invoice.getDateEmission() == null ? "" : DATE_FORMAT.format(invoice.getDateEmission()), rtl), ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.START);
        String customer = invoice.getAcheteur() == null || blank(invoice.getAcheteur().getNom()) ? labels.walkInCustomer() : invoice.getAcheteur().getNom();
        add(lines, labels.customer() + " : " + customer, ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.START);
        add(lines, "────────────────────────", ThermalReceiptContent.Kind.SEPARATOR, ThermalReceiptContent.Alignment.CENTER);

        List<LigneFacture> invoiceLines = invoice.getLignes() == null ? List.of() : invoice.getLignes();
        for (LigneFacture line : invoiceLines) {
            String name = !blank(line.getNomProduit()) ? line.getNomProduit() : safe(line.getProduitId());
            BigDecimal total = receiptLineTotalTtc(line);
            BigDecimal unit = receiptLineUnitPriceTtc(line, companyConfigService.getCurrencyDecimals());
            String qty = line.getQuantite() == null ? "0" : BigDecimal.valueOf(line.getQuantite()).stripTrailingZeros().toPlainString();
            add(lines, name, ThermalReceiptContent.Kind.ITEM, ThermalReceiptContent.Alignment.START);
            add(lines, directionalValue(qty + " " + safe(line.getUnite()) + "  ×  " + companyConfigService.formatCurrency(unit), rtl), ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.START);
            add(lines, labels.lineTotal() + " : " + directionalValue(companyConfigService.formatCurrency(total), rtl), ThermalReceiptContent.Kind.TOTAL, ThermalReceiptContent.Alignment.END);
        }

        add(lines, "────────────────────────", ThermalReceiptContent.Kind.SEPARATOR, ThermalReceiptContent.Alignment.CENTER);
        add(lines, labels.totalTtc() + " : " + directionalValue(companyConfigService.formatCurrency(invoice.getMontantTTC()), rtl), ThermalReceiptContent.Kind.TOTAL, ThermalReceiptContent.Alignment.START);
        if (invoice.getRemiseGlobale() != null && invoice.getRemiseGlobale().signum() > 0) {
            add(lines, labels.globalDiscount() + " : -" + directionalValue(companyConfigService.formatCurrency(invoice.getRemiseGlobale()), rtl), ThermalReceiptContent.Kind.TOTAL, ThermalReceiptContent.Alignment.START);
        }
        add(lines, labels.netToCollect() + " : " + directionalValue(companyConfigService.formatCurrency(invoice.netAEncaisser()), rtl), ThermalReceiptContent.Kind.EMPHASIS, ThermalReceiptContent.Alignment.START);
        add(lines, labels.paymentMethod() + " : " + labels.paymentMode(invoice.getModePaiement()), ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.START);
        add(lines, labels.amountPaid() + " : " + directionalValue(companyConfigService.formatCurrency(invoice.getMontantPaye()), rtl), ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.START);
        add(lines, labels.remaining() + " : " + directionalValue(companyConfigService.formatCurrency(invoice.getResteAPayer()), rtl), ThermalReceiptContent.Kind.LABEL, ThermalReceiptContent.Alignment.START);
        add(lines, "────────────────────────", ThermalReceiptContent.Kind.SEPARATOR, ThermalReceiptContent.Alignment.CENTER);
        add(lines, labels.thankYou(), ThermalReceiptContent.Kind.FOOTER, ThermalReceiptContent.Alignment.CENTER);
        return new ThermalReceiptContent(paperWidthMm, rtl, lines);
    }

    private BigDecimal receiptLineTotalTtc(LigneFacture line) {
        if (line.getTotalTTC() != null) return line.getTotalTTC();
        if (line.getNetHT() != null || line.getVatAmount() != null) {
            BigDecimal netHt = line.getNetHT() != null ? line.getNetHT() : line.getSousTotal();
            return zero(netHt).add(zero(line.getVatAmount()));
        }
        if (Boolean.TRUE.equals(line.getPrixTtcSaisi()) || Boolean.TRUE.equals(line.getTaxIncludedInPrice())) {
            return zero(line.getPrixUnitaire()).multiply(BigDecimal.valueOf(line.getQuantite() == null ? 0d : line.getQuantite()));
        }
        return zero(line.getSousTotal());
    }

    private BigDecimal receiptLineUnitPriceTtc(LigneFacture line, int decimals) {
        BigDecimal quantity = BigDecimal.valueOf(line.getQuantite() == null ? 0d : line.getQuantite());
        if (quantity.signum() > 0 && (line.getTotalTTC() != null || line.getNetHT() != null || line.getVatAmount() != null)) {
            return receiptLineTotalTtc(line).divide(quantity, decimals, RoundingMode.HALF_UP);
        }
        return zero(line.getPrixUnitaire());
    }

    private void addIfPresent(List<ThermalReceiptContent.Line> lines, String text, ThermalReceiptContent.Kind kind, ThermalReceiptContent.Alignment alignment) {
        if (!blank(text)) add(lines, text.trim(), kind, alignment);
    }

    private void add(List<ThermalReceiptContent.Line> lines, String text, ThermalReceiptContent.Kind kind, ThermalReceiptContent.Alignment alignment) {
        lines.add(new ThermalReceiptContent.Line(safe(text), kind, alignment));
    }

    private BigDecimal zero(BigDecimal value) { return value == null ? BigDecimal.ZERO : value; }
    private String safe(String value) { return value == null ? "" : value; }
    private boolean blank(String value) { return value == null || value.isBlank(); }

    private String directionalValue(String value, boolean rtl) {
        String text = safe(value);
        return rtl && !text.isEmpty() ? "\u200e" + text + "\u200e" : text;
    }
}
