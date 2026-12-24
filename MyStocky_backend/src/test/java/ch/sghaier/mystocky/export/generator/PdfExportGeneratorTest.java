package ch.sghaier.mystocky.export.generator;

import ch.sghaier.mystocky.entities.facture.EInvoiceSignatureData;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary;
import ch.sghaier.mystocky.entities.facture.TaxTreatment;
import ch.sghaier.mystocky.export.generator.invoice.InvoiceQrGeneratorService;
import ch.sghaier.mystocky.export.providers.ExportContext;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.services.UiConfigService;
import ch.sghaier.mystocky.services.facture.InvoiceTraceabilityService;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.services.produit.CommercialUnitSemanticsService;
import ch.sghaier.mystocky.services.produit.StockInfoAggregator;
import ch.sghaier.mystocky.services.produit.StockUnitConverter;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.ArrayList;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PdfExportGeneratorTest {

    @Mock
    private UiConfigService uiConfigService;

    @Mock
    private JpaProductRepository jpaProductRepository;

    @Mock
    private InvoiceTraceabilityService invoiceTraceabilityService;

    @Mock
    private ch.sghaier.mystocky.services.CompanyConfigService companyConfigService;

    private PdfExportGenerator generator;
    private InvoiceQrGeneratorService qrGeneratorService;

    @BeforeEach
    void setUp() {
        qrGeneratorService = new InvoiceQrGeneratorService();
        var parser = new ProductJsonParser(new com.fasterxml.jackson.databind.ObjectMapper(), mock(StockInfoAggregator.class));
        generator = new PdfExportGenerator(
                uiConfigService,
                jpaProductRepository,
                new CommercialUnitSemanticsService(new StockUnitConverter(), parser),
                qrGeneratorService,
                invoiceTraceabilityService,
                parser,
                companyConfigService
        );

    }

    @Test
    void generateShouldRenderSaleInvoiceA4TemplateWithTraceability() throws Exception {
        when(companyConfigService.getReceiptCompanyDetails()).thenReturn(
                new ch.sghaier.mystocky.services.CompanyConfigService.ReceiptCompanyDetails("Cafe SMP", "Rue de Tunis", "12345678")
        );
        when(companyConfigService.formatCurrency(any())).thenAnswer(invocation -> {
            BigDecimal value = invocation.getArgument(0);
            return (value == null ? "0.000" : value.toPlainString()) + " TND";
        });
        when(companyConfigService.getCurrencyDecimals()).thenReturn(3);
        Facture facture = saleInvoice();
        facture.setRemiseGlobale(new BigDecimal("10.000"));

        byte[] pdf = generator.generate(contextFor(facture));
        String text = extractText(pdf);

        assertTrue(pdf.length > 1_000);
        assertTrue(text.contains("RECU DE VENTE"));
        assertTrue(text.contains("Cafe SMP"));
        assertTrue(text.contains("Rue de Tunis"));
        assertTrue(text.contains("12345678"));
        assertTrue(text.contains("Client"));
        assertTrue(text.contains("Client POS"));
        assertTrue(text.contains("Cafe premium"));
        assertTrue(text.contains("Total TTC"));
        assertTrue(text.contains("Mode de paiement"));
        assertTrue(text.contains("Merci de votre achat"));
        assertTrue(!text.contains("Sortie de stock (OUT)"));
        assertTrue(!text.contains("sourcePurchaseInvoiceId=purchase-777"));
        assertTrue(text.contains("Remise globale"));
        assertTrue(text.contains("NET A ENCAISSER"));
        assertTrue(text.contains("Reste a payer"));
        assertTrue(text.contains("QR de verification"));
    }

    @Test
    void qrPayloadShouldFollowInvoiceValidationJsonContract() {
        Facture facture = saleInvoice();
        LocalDateTime timestamp = LocalDateTime.of(2026, 5, 23, 10, 15);

        String payload = qrGeneratorService.buildValidationPayload(facture, "SALE", timestamp);

        assertTrue(payload.startsWith("{"));
        assertTrue(payload.contains("\"invoiceId\":\"sale-1\""));
        assertTrue(payload.contains("\"type\":\"SALE\""));
        assertTrue(payload.contains("\"timestamp\":\"2026-05-23T10:15\""));
        assertTrue(payload.contains("\"hash\":\""));
    }

    @Test
    void taxNamesAreLocalizedByBackendCodeAndCustomNamesArePreserved() {
        assertEquals("TVA normale 19 %", ReceiptLabels.forLanguage(ReceiptLanguage.FR).taxName("TVA_19", "TVA Normale 19%"));
        assertEquals("Standard VAT 19%", ReceiptLabels.forLanguage(ReceiptLanguage.EN).taxName("TVA_19", "TVA Normale 19%"));
        assertEquals("الأداء العادي 19٪", ReceiptLabels.forLanguage(ReceiptLanguage.AR).taxName("TVA_19", "TVA Normale 19%"));
        assertEquals("Non applicable", ReceiptLabels.forLanguage(ReceiptLanguage.FR).taxName("NA_0", "Non applicable"));
        assertEquals("Not applicable", ReceiptLabels.forLanguage(ReceiptLanguage.EN).taxName("NA_0", "Non applicable"));
        assertEquals("غير منطبق", ReceiptLabels.forLanguage(ReceiptLanguage.AR).taxName("NA_0", "Non applicable"));
        assertEquals("Custom zero tax", ReceiptLabels.forLanguage(ReceiptLanguage.AR).taxName("CUSTOM_0", "Custom zero tax"));
    }

    @Test
    void receiptPdfUsesRequestedLanguageAndPreservesAmounts() throws Exception {
        when(companyConfigService.getReceiptCompanyDetails()).thenReturn(
                new ch.sghaier.mystocky.services.CompanyConfigService.ReceiptCompanyDetails("Cafe SMP", "Rue de Tunis", "12345678")
        );
        when(companyConfigService.formatCurrency(any())).thenAnswer(invocation -> {
            BigDecimal value = invocation.getArgument(0);
            return (value == null ? "0.000" : value.toPlainString()) + " TND";
        });
        when(companyConfigService.getCurrencyDecimals()).thenReturn(3);

        Facture facture = saleInvoice();
        byte[] frenchPdf = generator.generate(contextFor(facture, ReceiptLanguage.FR));
        byte[] englishPdf = generator.generate(contextFor(facture, ReceiptLanguage.EN));
        byte[] arabicPdf = generator.generate(contextFor(facture, ReceiptLanguage.AR));
        String french = extractText(frenchPdf);
        String english = extractText(englishPdf);
        String arabic = extractText(arabicPdf);

        assertTrue(french.contains("RECU DE VENTE"));
        assertTrue(french.contains("Mode de paiement"));
        assertTrue(english.contains("SALES RECEIPT"));
        assertTrue(english.contains("Payment method"));
        assertTrue(english.contains("UNIT PRICE INCL. TAX"));
        assertTrue(!english.contains("TTC"));
        assertTrue(arabic.contains("إيصال بيع"));
        assertTrue(arabic.contains("طريقة الدفع"));
        assertTrue(arabic.contains("2 piece"));
        assertEquals(currencyValues(french), currencyValues(english));
        assertEquals(currencyValues(french), currencyValues(arabic));
        assertTrue(hasEmbeddedArabicFont(arabicPdf));

        String previewDirectory = System.getProperty("smp.receipt.preview.dir");
        if (previewDirectory != null && !previewDirectory.isBlank()) {
            Path directory = Path.of(previewDirectory);
            Files.createDirectories(directory);
            Files.write(directory.resolve("receipt-fr.pdf"), frenchPdf);
            Files.write(directory.resolve("receipt-en.pdf"), englishPdf);
            Files.write(directory.resolve("receipt-ar.pdf"), arabicPdf);
        }
    }

    @Test
    void receiptPdfPrintsAllTaxGroupsTreatmentAndLineCountsInEachLanguage() throws Exception {
        when(companyConfigService.getReceiptCompanyDetails()).thenReturn(
                new ch.sghaier.mystocky.services.CompanyConfigService.ReceiptCompanyDetails("Cafe SMP", "Rue de Tunis", "12345678")
        );
        when(companyConfigService.formatCurrency(any())).thenAnswer(invocation -> {
            BigDecimal value = invocation.getArgument(0);
            return (value == null ? "0.000" : value.toPlainString()) + " TND";
        });
        when(companyConfigService.getCurrencyDecimals()).thenReturn(3);

        Facture facture = saleInvoice();
        facture.setTaxSummary(List.of(
                new InvoiceTaxSummary("TVA_19", "TVA standard", new BigDecimal("0.190"),
                        new BigDecimal("10.000"), new BigDecimal("1.900"), 2, TaxTreatment.TAXABLE),
                new InvoiceTaxSummary("EXO_0", "Exonération", BigDecimal.ZERO,
                        new BigDecimal("5.000"), BigDecimal.ZERO, 1, TaxTreatment.EXEMPT),
                new InvoiceTaxSummary("ZERO_0", "Taux zéro", BigDecimal.ZERO,
                        new BigDecimal("3.000"), BigDecimal.ZERO, 1, TaxTreatment.ZERO_RATED),
                new InvoiceTaxSummary("NA_0", "Non applicable", BigDecimal.ZERO,
                        new BigDecimal("2.000"), BigDecimal.ZERO, 3, TaxTreatment.NOT_APPLICABLE)
        ));

        for (ReceiptLanguage language : List.of(ReceiptLanguage.FR, ReceiptLanguage.EN, ReceiptLanguage.AR)) {
            byte[] pdf = generator.generate(contextFor(facture, language));
            String text = extractText(pdf);
            assertTrue(text.contains(ReceiptLabels.forLanguage(language).taxBreakdown()));
            assertTrue(text.contains("TVA_19"));
            assertTrue(text.contains("EXO_0"));
            assertTrue(text.contains("ZERO_0"));
            assertTrue(text.contains("NA_0"));
            assertTrue(text.contains("3"));
            assertTrue(text.contains("1.900 TND"));
            String localizedTaxableName = switch (language) {
                case FR -> "TVA normale 19 %";
                case EN -> "Standard VAT 19%";
                case AR -> "الأداء العادي 19٪";
            };
            String localizedExemptName = switch (language) {
                case FR -> "Exonéré 0 %";
                case EN -> "Exempt 0%";
                case AR -> "معفى 0٪";
            };
            String localizedZeroRatedName = switch (language) {
                case FR -> "Taux zéro 0 %";
                case EN -> "Zero-rated 0%";
                case AR -> "نسبة صفر 0٪";
            };
            String localizedNotApplicableName = switch (language) {
                case FR -> "Non applicable";
                case EN -> "Not applicable";
                case AR -> "غير منطبق";
            };
            if (language == ReceiptLanguage.AR) {
                assertTrue(!text.contains("TVA standard"));
                assertTrue(!text.contains("Exonération"));
                assertTrue(!text.contains("Taux"));
                assertTrue(!text.contains("Non applicable"));
            } else {
                assertTrue(text.contains(localizedTaxableName));
                assertTrue(text.contains(localizedExemptName));
            }
            if (language == ReceiptLanguage.AR) {
                assertTrue(!text.contains("Taux zéro"));
            } else {
                assertTrue(text.contains(localizedZeroRatedName));
                assertTrue(text.contains(localizedNotApplicableName));
            }

            String previewDirectory = System.getProperty("smp.receipt.preview.dir");
            if (previewDirectory != null && !previewDirectory.isBlank()) {
                Path directory = Path.of(previewDirectory);
                Files.createDirectories(directory);
                Files.write(directory.resolve("receipt-tax-breakdown-" + language.name().toLowerCase() + ".pdf"), pdf);
            }
        }
    }

    @Test
    void receiptPdfTaxBreakdownFlowsAcrossPagesForManyTaxGroups() throws Exception {
        when(companyConfigService.getReceiptCompanyDetails()).thenReturn(
                new ch.sghaier.mystocky.services.CompanyConfigService.ReceiptCompanyDetails("Cafe SMP", "Rue de Tunis", "12345678")
        );
        when(companyConfigService.formatCurrency(any())).thenAnswer(invocation -> {
            BigDecimal value = invocation.getArgument(0);
            return (value == null ? "0.000" : value.toPlainString()) + " TND";
        });
        when(companyConfigService.getCurrencyDecimals()).thenReturn(3);

        Facture facture = saleInvoice();
        List<InvoiceTaxSummary> summary = new ArrayList<>();
        for (int index = 0; index < 45; index++) {
            summary.add(new InvoiceTaxSummary("TAX_" + index, "Fiscal group " + index,
                    new BigDecimal("0.190"), new BigDecimal("10.000"),
                    new BigDecimal("1.900"), 1, TaxTreatment.TAXABLE));
        }
        facture.setTaxSummary(summary);

        byte[] pdf = generator.generate(contextFor(facture));

        try (PDDocument document = Loader.loadPDF(pdf)) {
            assertTrue(document.getNumberOfPages() > 1);
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("TAX_0"));
            assertTrue(text.contains("TAX_44"));
        }

        String previewDirectory = System.getProperty("smp.receipt.preview.dir");
        if (previewDirectory != null && !previewDirectory.isBlank()) {
            Path directory = Path.of(previewDirectory);
            Files.createDirectories(directory);
            Files.write(directory.resolve("receipt-multipage.pdf"), pdf);
        }
    }

    private ExportContext contextFor(Facture facture) {
        return contextFor(facture, ReceiptLanguage.FR);
    }

    private ExportContext contextFor(Facture facture, ReceiptLanguage language) {
        return ExportContext.builder()
                .titre("Facture")
                .applicationName("Stock Manager Pro")
                .generatedAt(LocalDateTime.of(2026, 5, 23, 10, 15))
                .receiptFacture(facture)
                .includeQr(true)
                .receiptNotes("Test verrouillage template A4")
                .receiptLanguage(language)
                .build();
    }

    private List<String> currencyValues(String text) {
        Matcher matcher = Pattern.compile("[0-9]+\\.[0-9]{3} TND").matcher(text);
        List<String> values = new ArrayList<>();
        while (matcher.find()) {
            values.add(matcher.group());
        }
        values.sort(String::compareTo);
        return values;
    }

    private boolean hasEmbeddedArabicFont(byte[] pdf) throws Exception {
        try (PDDocument document = Loader.loadPDF(pdf)) {
            for (var fontName : document.getPage(0).getResources().getFontNames()) {
                PDFont font = document.getPage(0).getResources().getFont(fontName);
                if (font.isEmbedded() && font.getName().contains("NotoSansArabic")) {
                    return true;
                }
            }
            return false;
        }
    }

    private Facture saleInvoice() {
        return Facture.builder()
                .id("sale-1")
                .type(TypeFacture.VENTE)
                .numeroFacture("VEN-2026-0007")
                .acheteur(FactureParty.builder().nom("Client POS").build())
                .dateEmission(LocalDate.of(2026, 5, 23))
                .statut(FactureStatus.PAYEE)
                .modePaiement(ch.sghaier.mystocky.entities.facture.ModePaiement.ESPECES)
                .lignes(List.of(LigneFacture.builder()
                        .produitId("prod-sale-1")
                        .nomProduit("Cafe premium")
                        .quantite(2d)
                        .unite("piece")
                        .localisation("MAGASIN")
                        .prixUnitaire(new BigDecimal("7.500"))
                        .sousTotal(new BigDecimal("15.000"))
                        .totalTTC(new BigDecimal("17.850"))
                        .sourcePurchaseInvoiceId("purchase-777")
                        .build()))
                .montantHT(new BigDecimal("15.000"))
                .tva(new BigDecimal("2.850"))
                .montantTTC(new BigDecimal("17.850"))
                .montantPaye(new BigDecimal("7.850"))
                .eInvoiceSignatureData(signatureData())
                .build();
    }

    private EInvoiceSignatureData signatureData() {
        return EInvoiceSignatureData.builder()
                .signatureValue("signature-value-locked-for-test")
                .payloadHash("payload-hash-locked-for-test")
                .signedAt(LocalDateTime.of(2026, 5, 23, 9, 30))
                .build();
    }

    private String extractText(byte[] pdf) throws Exception {
        try (PDDocument document = Loader.loadPDF(pdf)) {
            return new PDFTextStripper().getText(document);
        }
    }
}
