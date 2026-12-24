package ch.sghaier.mystocky.export.generator;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;
import ch.sghaier.mystocky.services.CompanyConfigService;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ThermalReceiptRendererTest {
    private CompanyConfigService companyConfig;
    private ThermalReceiptContentFactory contentFactory;
    private ThermalReceiptRenderer renderer;

    @BeforeEach
    void setUp() {
        companyConfig = mock(CompanyConfigService.class);
        when(companyConfig.getReceiptCompanyDetails()).thenReturn(
                new CompanyConfigService.ReceiptCompanyDetails("SMP Café", "Rue de Tunis", "98123456"));
        when(companyConfig.getCurrencyDecimals()).thenReturn(3);
        when(companyConfig.formatCurrency(any())).thenAnswer(call -> {
            BigDecimal amount = call.getArgument(0);
            return amount.setScale(3).toPlainString() + " TND";
        });
        contentFactory = new ThermalReceiptContentFactory(companyConfig);
        renderer = new ThermalReceiptRenderer();
    }

    @Test
    void thermalPdfUsesNarrowPageAndKeepsCommercialTotals() throws Exception {
        ThermalReceiptContent content = contentFactory.create(invoice(), ReceiptLanguage.FR, 58);
        byte[] pdf = renderer.renderPdf(content);

        try (PDDocument document = Loader.loadPDF(pdf)) {
            assertEquals(58f * 72f / 25.4f, document.getPage(0).getMediaBox().getWidth(), 0.1f);
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("RECU DE VENTE"));
            assertTrue(text.contains("15.000 TND"));
            assertTrue(text.contains("1.000 TND"));
            assertTrue(text.contains("14.000 TND"));
            assertTrue(text.contains("Article test"));
        }
    }

    @Test
    void arabicThermalPdfEmbedsUnicodeFontAndKeepsRtlLabels() throws Exception {
        byte[] pdf = renderer.renderPdf(contentFactory.create(invoice(), ReceiptLanguage.AR, 80));

        try (PDDocument document = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("إيصال"));
            boolean embeddedFontFound = false;
            for (var name : document.getPage(0).getResources().getFontNames()) {
                if (document.getPage(0).getResources().getFont(name).isEmbedded()) embeddedFontFound = true;
            }
            assertTrue(embeddedFontFound);
        }
    }

    @Test
    void escPosArtifactIsPrinterCommandStreamAndVariesWithPaperWidth() {
        ThermalReceiptContent content = contentFactory.create(invoice(), ReceiptLanguage.EN, 58);
        byte[] narrow = renderer.renderEscPos(content);
        byte[] wide = renderer.renderEscPos(contentFactory.create(invoice(), ReceiptLanguage.EN, 80));

        assertEquals(0x1b, narrow[0] & 0xff);
        assertEquals(0x40, narrow[1] & 0xff);
        assertTrue(narrow.length > 1000);
        assertTrue(wide.length > narrow.length);
        assertEquals(0x1d, narrow[narrow.length - 3] & 0xff);
        assertEquals(0x56, narrow[narrow.length - 2] & 0xff);
    }

    @Test
    void translationsOnlyChangeLabelsAndNeverCommercialValues() throws Exception {
        Facture invoice = invoice();
        for (var testCase : List.of(
                new LanguageExpectation(ReceiptLanguage.FR, "RECU DE VENTE"),
                new LanguageExpectation(ReceiptLanguage.EN, "SALES RECEIPT"),
                new LanguageExpectation(ReceiptLanguage.AR, "إيصال بيع"))) {
            ThermalReceiptContent content = contentFactory.create(invoice, testCase.language(), 80);
            List<String> totals = content.lines().stream()
                    .filter(line -> line.kind() == ThermalReceiptContent.Kind.EMPHASIS)
                    .map(ThermalReceiptContent.Line::text).toList();
            assertTrue(totals.get(0).contains("14.000 TND"));
            assertTrue(content.lines().stream().anyMatch(line -> line.text().contains(testCase.title())));
            byte[] pdf = renderer.renderPdf(content);
            String samplePath = System.getProperty("thermal.sample.path");
            if (testCase.language() == ReceiptLanguage.AR && samplePath != null && !samplePath.isBlank()) {
                Files.write(Path.of(samplePath), pdf);
            }
            try (PDDocument document = Loader.loadPDF(pdf)) {
                assertTrue(new PDFTextStripper().getText(document).contains(testCase.title()));
            } catch (Exception exception) {
                throw new AssertionError("Thermal PDF should render in " + testCase.language(), exception);
            }
        }
    }

    private record LanguageExpectation(ReceiptLanguage language, String title) {}

    private Facture invoice() {
        LigneFacture line = LigneFacture.builder()
                .nomProduit("Article test")
                .quantite(2d)
                .unite("Pièce")
                .prixUnitaire(new BigDecimal("7.500"))
                .sousTotal(new BigDecimal("15.000"))
                .totalTTC(new BigDecimal("15.000"))
                .prixTtcSaisi(true)
                .build();
        return Facture.builder()
                .id("invoice-1")
                .numeroFacture("VTE-000001")
                .dateEmission(LocalDate.of(2026, 9, 27))
                .acheteur(FactureParty.builder().nom("Client test").build())
                .lignes(List.of(line))
                .montantHT(new BigDecimal("12.605"))
                .tva(new BigDecimal("2.395"))
                .montantTTC(new BigDecimal("15.000"))
                .remiseGlobale(new BigDecimal("1.000"))
                .montantPaye(new BigDecimal("14.000"))
                .modePaiement(ModePaiement.ESPECES)
                .build();
    }
}
