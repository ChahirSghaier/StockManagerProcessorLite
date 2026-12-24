package ch.sghaier.mystocky.export.generator;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.export.dto.ExportFormat;
import ch.sghaier.mystocky.export.providers.ExportContext;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.HorizontalAlignment;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.VerticalAlignment;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import java.util.Map;

@Component
public class ExcelExportGenerator implements ExportGenerator {

    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private final ProductJsonParser productJsonParser;

    public ExcelExportGenerator(ProductJsonParser productJsonParser) {
        this.productJsonParser = productJsonParser;
    }

    @Override
    public ExportFormat supports() {
        return ExportFormat.EXCEL;
    }

    @Override
    public byte[] generate(ExportContext context) {
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {

            ExcelStyles styles = createStyles(workbook);
            createSummarySheet(workbook, context, styles);

            if (context.getFactures() != null && !context.getFactures().isEmpty()) {
                createFactureSheet(workbook, context.getFactures(), styles);
            }

            if (context.getProduits() != null && !context.getProduits().isEmpty()) {
                createProduitSheet(workbook, context.getProduits(), styles);
            }

            if (context.getAudits() != null && !context.getAudits().isEmpty()) {
                createAuditSheet(workbook, context.getAudits(), styles);
            }

            workbook.write(out);
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Erreur generation Excel", e);
        }
    }

    private void createSummarySheet(Workbook workbook, ExportContext context, ExcelStyles styles) {
        Sheet sheet = workbook.createSheet("Synthese");
        sheet.setDisplayGridlines(false);
        sheet.setColumnWidth(0, 5500);
        sheet.setColumnWidth(1, 4200);
        sheet.setColumnWidth(2, 9500);
        sheet.setColumnWidth(3, 4200);

        ReportProfile profile = resolveReportProfile(context);
        Row title = sheet.createRow(0);
        title.setHeightInPoints(28f);
        createTextCell(title, 0, "Stock Manager Pro", styles.title());
        sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, 3));

        Row subtitle = sheet.createRow(1);
        subtitle.setHeightInPoints(24f);
        createTextCell(subtitle, 0, profile.title(), styles.subtitle());
        createTextCell(subtitle, 2, "Genere le " + formatDateTime(resolveGeneratedAt(context)), styles.muted());
        sheet.addMergedRegion(new CellRangeAddress(1, 1, 0, 1));
        sheet.addMergedRegion(new CellRangeAddress(1, 1, 2, 3));

        Row narrative = sheet.createRow(3);
        narrative.setHeightInPoints(38f);
        createTextCell(narrative, 0, profile.narrative(), styles.note());
        sheet.addMergedRegion(new CellRangeAddress(3, 3, 0, 3));

        Row kpiHeader = sheet.createRow(5);
        createTextCell(kpiHeader, 0, "Indicateur", styles.header());
        createTextCell(kpiHeader, 1, "Valeur", styles.header());
        createTextCell(kpiHeader, 2, "Lecture metier", styles.header());
        createTextCell(kpiHeader, 3, "Priorite", styles.header());

        int rowIdx = 6;
        for (ReportMetric metric : buildReportMetrics(context, profile)) {
            Row row = sheet.createRow(rowIdx++);
            createTextCell(row, 0, metric.label(), styles.normal());
            createTextCell(row, 1, metric.value(), metric.highlight() ? styles.metricHighlight() : styles.metric());
            createTextCell(row, 2, metric.note(), styles.normal());
            createTextCell(row, 3, metric.highlight() ? "A suivre" : "Info", styles.center());
        }

        rowIdx += 1;
        Row chartTitle = sheet.createRow(rowIdx++);
        createTextCell(chartTitle, 0, "Lecture visuelle", styles.section());
        sheet.addMergedRegion(new CellRangeAddress(chartTitle.getRowNum(), chartTitle.getRowNum(), 0, 3));

        Row chartHeader = sheet.createRow(rowIdx++);
        createTextCell(chartHeader, 0, "Categorie", styles.header());
        createTextCell(chartHeader, 1, "Total", styles.header());
        createTextCell(chartHeader, 2, "Barre", styles.header());
        sheet.addMergedRegion(new CellRangeAddress(chartHeader.getRowNum(), chartHeader.getRowNum(), 2, 3));

        Map<String, Integer> series = buildReportSeries(context, profile);
        int max = series.values().stream().mapToInt(Integer::intValue).max().orElse(1);
        for (Map.Entry<String, Integer> entry : series.entrySet()) {
            Row row = sheet.createRow(rowIdx++);
            createTextCell(row, 0, entry.getKey(), styles.normal());
            createNumericCell(row, 1, entry.getValue(), styles.center());
            createTextCell(row, 2, buildBar(entry.getValue(), max), styles.bar());
            sheet.addMergedRegion(new CellRangeAddress(row.getRowNum(), row.getRowNum(), 2, 3));
        }

        rowIdx += 1;
        Row insightTitle = sheet.createRow(rowIdx++);
        createTextCell(insightTitle, 0, "Points de lecture", styles.section());
        sheet.addMergedRegion(new CellRangeAddress(insightTitle.getRowNum(), insightTitle.getRowNum(), 0, 3));

        for (String insight : buildReportInsights(context, profile)) {
            Row row = sheet.createRow(rowIdx++);
            createTextCell(row, 0, "- " + insight, styles.note());
            sheet.addMergedRegion(new CellRangeAddress(row.getRowNum(), row.getRowNum(), 0, 3));
        }
    }

    private void createFactureSheet(Workbook workbook, List<Facture> factures, ExcelStyles styles) {
        Sheet sheet = workbook.createSheet("Factures");
        String[] headers = {"Numero", "Partenaire", "Type", "Date emission", "Statut", "Montant HT", "TVA", "TTC brut", "Remise globale", "Net a encaisser", "Montant paye", "Reste a payer"};
        createHeaderRow(sheet, headers, styles.header());

        int rowIdx = 1;
        for (Facture facture : factures) {
            Row row = sheet.createRow(rowIdx++);
            createTextCell(row, 0, safe(facture.getNumeroFacture()), styles.normal());
            createTextCell(row, 1, resolveClientName(facture), styles.normal());
            createTextCell(row, 2, facture.getType() != null ? facture.getType().name() : "", styles.center());
            createTextCell(row, 3, facture.getDateEmission() != null ? facture.getDateEmission().toString() : "", styles.normal());
            createTextCell(row, 4, facture.getStatut() != null ? facture.getStatut().name() : "", styles.center());
            createMoneyCell(row, 5, facture.getMontantHT(), styles.money());
            createMoneyCell(row, 6, facture.getTva(), styles.money());
            createMoneyCell(row, 7, facture.getMontantTTC(), styles.money());
            createMoneyCell(row, 8, facture.getRemiseGlobale(), styles.money());
            createMoneyCell(row, 9, facture.netAEncaisser(), styles.money());
            createMoneyCell(row, 10, facture.getMontantPaye(), styles.money());
            createMoneyCell(row, 11, facture.getResteAPayer(), styles.moneyStrong());
        }

        finishDataSheet(sheet, headers.length, rowIdx);
    }

    private void createProduitSheet(Workbook workbook, List<ProductJpa> produits, ExcelStyles styles) {
        Sheet sheet = workbook.createSheet("Produits");
        String[] headers = {"SKU", "Nom", "Categorie", "Statut", "Actif", "Prix vente", "Stock total", "Estim. valeur commerciale", "Emplacements", "Photos"};
        createHeaderRow(sheet, headers, styles.header());

        int rowIdx = 1;
        for (ProductJpa produit : produits) {
            BigDecimal stockTotal = totalStock(produit);
            BigDecimal salePrice = resolveSalePrice(produit);
            Row row = sheet.createRow(rowIdx++);
            createTextCell(row, 0, safe(produit.getSku()), styles.normal());
            createTextCell(row, 1, safe(produit.getNom()), styles.normal());
            createTextCell(row, 2, safe(produit.getCategorieId()), styles.normal());
            createTextCell(row, 3, safe(produit.getStatut()), styles.center());
            createTextCell(row, 4, Boolean.TRUE.equals(produit.getActif()) ? "Oui" : "Non", styles.center());
            createMoneyCell(row, 5, salePrice, styles.money());
            createMoneyCell(row, 6, stockTotal, styles.money());
            createMoneyCell(row, 7, salePrice.multiply(stockTotal), styles.moneyStrong());
            createNumericCell(row, 8, productJsonParser.parseStock(produit).size(), styles.center());
            createNumericCell(row, 9, 0, styles.center()); // Images not loaded directly on ProductJpa for exports
        }

        finishDataSheet(sheet, headers.length, rowIdx);
    }

    private void createAuditSheet(Workbook workbook, List<AuditLogJpa> audits, ExcelStyles styles) {
        Sheet sheet = workbook.createSheet("Audit");
        String[] headers = {"Timestamp", "Action", "Entite", "EntityId", "UserId", "Status", "Details"};
        createHeaderRow(sheet, headers, styles.header());

        int rowIdx = 1;
        for (AuditLogJpa log : audits) {
            Row row = sheet.createRow(rowIdx++);
            createTextCell(row, 0, formatDateTime(log.getTimestamp()), styles.normal());
            createTextCell(row, 1, safe(log.getAction()), styles.normal());
            createTextCell(row, 2, safe(log.getEntityType()), styles.normal());
            createTextCell(row, 3, safe(log.getEntityId()), styles.normal());
            createTextCell(row, 4, safe(log.getUserId()), styles.normal());
            createTextCell(row, 5, safe(log.getStatus()), styles.center());
            createTextCell(row, 6, safe(log.getDetails()), styles.normalWrap());
        }

        finishDataSheet(sheet, headers.length, rowIdx);
    }

    private void createHeaderRow(Sheet sheet, String[] headers, CellStyle headerStyle) {
        Row headerRow = sheet.createRow(0);
        headerRow.setHeightInPoints(24f);
        for (int i = 0; i < headers.length; i++) {
            createTextCell(headerRow, i, headers[i], headerStyle);
        }
    }

    private void finishDataSheet(Sheet sheet, int columns, int rows) {
        sheet.createFreezePane(0, 1);
        if (rows > 1) {
            sheet.setAutoFilter(new CellRangeAddress(0, rows - 1, 0, columns - 1));
        }
        for (int i = 0; i < columns; i++) {
            sheet.autoSizeColumn(i);
            int width = sheet.getColumnWidth(i);
            sheet.setColumnWidth(i, Math.min(Math.max(width + 700, 3200), 12000));
        }
    }

    private ExcelStyles createStyles(Workbook workbook) {
        Font whiteBold = workbook.createFont();
        whiteBold.setBold(true);
        whiteBold.setColor(IndexedColors.WHITE.getIndex());

        Font darkBold = workbook.createFont();
        darkBold.setBold(true);
        darkBold.setColor(IndexedColors.DARK_BLUE.getIndex());

        Font muted = workbook.createFont();
        muted.setColor(IndexedColors.GREY_50_PERCENT.getIndex());

        Font accent = workbook.createFont();
        accent.setBold(true);
        accent.setColor(IndexedColors.TEAL.getIndex());

        CellStyle title = base(workbook);
        title.setFont(whiteBold);
        title.setFillForegroundColor(IndexedColors.DARK_TEAL.getIndex());
        title.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        title.setAlignment(HorizontalAlignment.LEFT);

        CellStyle subtitle = base(workbook);
        subtitle.setFont(darkBold);
        subtitle.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        subtitle.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        CellStyle header = base(workbook);
        header.setFont(whiteBold);
        header.setFillForegroundColor(IndexedColors.DARK_BLUE.getIndex());
        header.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        header.setAlignment(HorizontalAlignment.CENTER);

        CellStyle section = base(workbook);
        section.setFont(accent);
        section.setFillForegroundColor(IndexedColors.LIGHT_TURQUOISE.getIndex());
        section.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        CellStyle normal = base(workbook);

        CellStyle normalWrap = base(workbook);
        normalWrap.setWrapText(true);

        CellStyle center = base(workbook);
        center.setAlignment(HorizontalAlignment.CENTER);

        CellStyle mutedStyle = base(workbook);
        mutedStyle.setFont(muted);
        mutedStyle.setAlignment(HorizontalAlignment.RIGHT);

        CellStyle note = base(workbook);
        note.setWrapText(true);
        note.setFillForegroundColor(IndexedColors.LEMON_CHIFFON.getIndex());
        note.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        CellStyle metric = base(workbook);
        metric.setFont(darkBold);
        metric.setAlignment(HorizontalAlignment.CENTER);
        metric.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        metric.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        CellStyle metricHighlight = base(workbook);
        metricHighlight.setFont(whiteBold);
        metricHighlight.setAlignment(HorizontalAlignment.CENTER);
        metricHighlight.setFillForegroundColor(IndexedColors.TEAL.getIndex());
        metricHighlight.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        CellStyle money = base(workbook);
        money.setDataFormat(workbook.createDataFormat().getFormat("#,##0.000"));
        money.setAlignment(HorizontalAlignment.RIGHT);

        CellStyle moneyStrong = base(workbook);
        moneyStrong.setFont(darkBold);
        moneyStrong.setDataFormat(workbook.createDataFormat().getFormat("#,##0.000"));
        moneyStrong.setAlignment(HorizontalAlignment.RIGHT);
        moneyStrong.setFillForegroundColor(IndexedColors.LIGHT_GREEN.getIndex());
        moneyStrong.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        CellStyle bar = base(workbook);
        bar.setFont(accent);
        bar.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        bar.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        return new ExcelStyles(title, subtitle, header, section, normal, normalWrap, center, mutedStyle, note, metric, metricHighlight, money, moneyStrong, bar);
    }

    private CellStyle base(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        style.setVerticalAlignment(VerticalAlignment.CENTER);
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setTopBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setRightBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setBottomBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setLeftBorderColor(IndexedColors.GREY_25_PERCENT.getIndex());
        return style;
    }

    private void createTextCell(Row row, int index, String value, CellStyle style) {
        Cell cell = row.createCell(index);
        cell.setCellValue(safe(value));
        cell.setCellStyle(style);
    }

    private void createNumericCell(Row row, int index, Number value, CellStyle style) {
        Cell cell = row.createCell(index);
        cell.setCellValue(value == null ? 0d : value.doubleValue());
        cell.setCellStyle(style);
    }

    private void createMoneyCell(Row row, int index, BigDecimal value, CellStyle style) {
        Cell cell = row.createCell(index);
        cell.setCellValue((value == null ? BigDecimal.ZERO : value).doubleValue());
        cell.setCellStyle(style);
    }

    private ReportProfile resolveReportProfile(ExportContext context) {
        if (context.getProduits() != null) {
            return new ReportProfile(
                    "Rapport stock",
                    "Ce fichier regroupe les indicateurs produits, la valeur estimee du stock et les alertes de disponibilite.",
                    ReportKind.PRODUCT
            );
        }
        if (context.getAudits() != null) {
            return new ReportProfile(
                    "Rapport audit",
                    "Ce fichier transforme les evenements techniques en lecture de controle: actions, statuts et acteurs.",
                    ReportKind.AUDIT
            );
        }
        return new ReportProfile(
                "Rapport factures",
                "Ce fichier donne une vision financiere exploitable: volume facture, paiement, reste a encaisser et statuts.",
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
                    new ReportMetric("Produits", String.valueOf(produits.size()), "Nombre de produits exportes.", true),
                    new ReportMetric("Actifs", String.valueOf(active), "Produits disponibles dans le catalogue.", false),
                    new ReportMetric("Rupture", String.valueOf(rupture), "Produits a traiter rapidement.", rupture > 0),
                    new ReportMetric("Estimation valeur commerciale", money(stockValue) + " TND", "Valeur du stock estimee au prix de vente.", true)
            );
        }

        if (profile.kind() == ReportKind.AUDIT) {
            List<AuditLogJpa> audits = context.getAudits() == null ? List.of() : context.getAudits();
            long success = audits.stream().filter(a -> isSuccessStatus(a.getStatus())).count();
            long failed = audits.stream().filter(a -> isFailureStatus(a.getStatus())).count();
            long users = audits.stream().map(AuditLogJpa::getUserId).filter(v -> v != null && !v.isBlank()).distinct().count();
            return List.of(
                    new ReportMetric("Actions", String.valueOf(audits.size()), "Evenements exportes.", true),
                    new ReportMetric("Succes", String.valueOf(success), "Operations terminees correctement.", false),
                    new ReportMetric("A surveiller", String.valueOf(failed), "Echecs ou anomalies a verifier.", failed > 0),
                    new ReportMetric("Utilisateurs", String.valueOf(users), "Acteurs distincts dans le perimetre.", false)
            );
        }

        List<Facture> factures = context.getFactures() == null ? List.of() : context.getFactures();
        BigDecimal totalTtc = factures.stream().map(f -> safeMoney(f.getMontantTTC())).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal remaining = factures.stream().map(f -> safeMoney(f.getResteAPayer())).reduce(BigDecimal.ZERO, BigDecimal::add);
        long paid = factures.stream().filter(f -> f.getStatut() != null && "PAYEE".equalsIgnoreCase(f.getStatut().name())).count();
        return List.of(
                new ReportMetric("Factures", String.valueOf(factures.size()), "Pieces facturees dans l'export.", true),
                new ReportMetric("Payees", String.valueOf(paid), "Factures totalement soldees.", false),
                new ReportMetric("Total TTC", money(totalTtc) + " TND", "Volume financier brut.", true),
                new ReportMetric("Reste", money(remaining) + " TND", "Montant restant a encaisser.", remaining.compareTo(BigDecimal.ZERO) > 0)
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
            return ensureSeries(series);
        }
        List<Facture> factures = context.getFactures() == null ? List.of() : context.getFactures();
        factures.stream().map(f -> f.getStatut() == null ? "N/A" : f.getStatut().name())
                .forEach(status -> series.merge(status, 1, Integer::sum));
        return ensureSeries(series);
    }

    private List<String> buildReportInsights(ExportContext context, ReportProfile profile) {
        if (profile.kind() == ReportKind.PRODUCT) {
            long rupture = (context.getProduits() == null ? List.<ProductJpa>of() : context.getProduits()).stream()
                    .filter(p -> totalStock(p).compareTo(BigDecimal.ZERO) <= 0)
                    .count();
            return List.of(
                    "Prioriser les ruptures avant les ventes terrain pour eviter les ecarts caisse/stock.",
                    "L'estimation de la valeur commerciale est basee sur le prix de vente courant et reste indicative.",
                    rupture > 0 ? rupture + " produit(s) demandent une action de reassort." : "Aucune rupture detectee dans ce perimetre."
            );
        }
        if (profile.kind() == ReportKind.AUDIT) {
            return List.of(
                    "Lire les evenements par statut pour isoler les actions a risque.",
                    "Croiser utilisateur, entite et date pour reconstituer une sequence operationnelle.",
                    "Conserver cet export comme trace hors systeme en cas de controle."
            );
        }
        return List.of(
                "Le total TTC et le reste a encaisser permettent de prioriser les controles paiement.",
                "Les statuts partiels ou non soldes doivent etre traites avant cloture de periode.",
                "Les montants proviennent du backend, source de verite fiscale et comptable."
        );
    }

    private Map<String, Integer> ensureSeries(Map<String, Integer> series) {
        if (series.isEmpty()) {
            series.put("Aucune donnee", 0);
        }
        return series;
    }

    private String buildBar(int value, int max) {
        int units = max <= 0 || value <= 0 ? 0 : Math.max(1, Math.round((value * 26f) / max));
        return "#".repeat(units);
    }

    private boolean isSuccessStatus(String status) {
        String normalized = safe(status).toUpperCase();
        return "SUCCESS".equals(normalized) || "SUCCES".equals(normalized) || "OK".equals(normalized);
    }

    private boolean isFailureStatus(String status) {
        String normalized = safe(status).toUpperCase();
        return "ERROR".equals(normalized) || "FAILED".equals(normalized) || "ECHEC".equals(normalized);
    }

    private LocalDateTime resolveGeneratedAt(ExportContext context) {
        return context.getGeneratedAt() == null ? LocalDateTime.now() : context.getGeneratedAt();
    }

    private String formatDateTime(LocalDateTime value) {
        return value == null ? "" : value.format(DATE_TIME_FORMATTER);
    }

    private String resolveClientName(Facture facture) {
        if (facture == null) {
            return "-";
        }
        if (facture.getAcheteur() != null && facture.getAcheteur().getNom() != null
                && !facture.getAcheteur().getNom().isBlank()) {
            return facture.getAcheteur().getNom().trim();
        }
        if (facture.getFournisseur() != null && !facture.getFournisseur().isBlank()) {
            return facture.getFournisseur().trim();
        }
        return "Client comptoir";
    }

    private String safe(String value) {
        return value == null ? "" : value;
    }

    private String money(BigDecimal value) {
        return safeMoney(value).setScale(2, RoundingMode.HALF_UP).toPlainString();
    }

    private BigDecimal safeMoney(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private BigDecimal resolveSalePrice(ProductJpa produit) {
        if (produit == null || produit.getPrixVente() == null) {
            return BigDecimal.ZERO;
        }
        return produit.getPrixVente();
    }

    private BigDecimal totalStock(ProductJpa produit) {
        if (produit == null) {
            return BigDecimal.ZERO;
        }
        Map<String, StockInfo> stock = productJsonParser.parseStock(produit);
        if (stock == null || stock.isEmpty()) {
            return BigDecimal.ZERO;
        }
        return stock.values().stream()
                .map(s -> s == null || s.getQuantiteActuelle() == null ? BigDecimal.ZERO : s.getQuantiteActuelle())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private enum ReportKind {
        PRODUCT,
        INVOICE,
        AUDIT
    }

    private record ReportProfile(String title, String narrative, ReportKind kind) {
    }

    private record ReportMetric(String label, String value, String note, boolean highlight) {
    }

    private record ExcelStyles(
            CellStyle title,
            CellStyle subtitle,
            CellStyle header,
            CellStyle section,
            CellStyle normal,
            CellStyle normalWrap,
            CellStyle center,
            CellStyle muted,
            CellStyle note,
            CellStyle metric,
            CellStyle metricHighlight,
            CellStyle money,
            CellStyle moneyStrong,
            CellStyle bar
    ) {
    }
}
