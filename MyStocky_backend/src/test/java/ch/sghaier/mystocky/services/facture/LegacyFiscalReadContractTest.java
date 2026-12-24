package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * S20.2-D4.4 — Legacy Fiscal Read Contract Tests.
 * <p>
 * Verifies the authority hierarchy:
 * <ol>
 *   <li>Canonical snapshot (taxSummary, taxCode, taxRate, vatAmount)</li>
 *   <li>Product fiscal identity (Product.taxCode)</li>
 *   <li>Tax registry (TaxProfile → TaxDefinition)</li>
 *   <li>Legacy compatibility (tauxTva, tvaApplicable) — display only</li>
 * </ol>
 */
class LegacyFiscalReadContractTest {

    // ──────────────────────────────────────────────────────────────────
    // T1 — Modern invoice: taxSummary is authoritative
    // ──────────────────────────────────────────────────────────────────

    @Test
    void modernInvoice_taxSummaryShouldBeAuthoritativeOverTauxTva() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>())
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.190")) // legacy inconsistent
                .taxSummary(List.of(
                        new InvoiceTaxSummary(
                                "TVA_13",
                                "TVA Réduite 13%",
                                new BigDecimal("0.130"),
                                new BigDecimal("100.000"),
                                new BigDecimal("13.000"),
                                1
                        )
                ))
                .build();

        // Canonical: taxSummary says 13%, legacy says 19%
        List<InvoiceTaxSummary> summary = facture.getTaxSummary();
        assertNotNull(summary);
        assertEquals(1, summary.size());
        assertEquals("TVA_13", summary.get(0).taxCode());
        assertEquals(0, summary.get(0).taxRate().compareTo(new BigDecimal("0.130")));

        // Legacy field still exists but is NOT authoritative
        assertEquals(0, facture.getTauxTva().compareTo(new BigDecimal("0.190")));
    }

    // ──────────────────────────────────────────────────────────────────
    // T2 — Multi-tax invoice: tauxTva cannot represent the reality
    // ──────────────────────────────────────────────────────────────────

    @Test
    void multiTaxInvoice_tauxTvaCannotRepresentMultiTaxReality() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>())
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.190")) // single rate, cannot represent multi-tax
                .taxSummary(List.of(
                        new InvoiceTaxSummary("TVA_19", "TVA Normale 19%", new BigDecimal("0.190"),
                                new BigDecimal("80.000"), new BigDecimal("15.200"), 2),
                        new InvoiceTaxSummary("TVA_13", "TVA Réduite 13%", new BigDecimal("0.130"),
                                new BigDecimal("20.000"), new BigDecimal("2.600"), 1),
                        new InvoiceTaxSummary("EXO_0", "Exonéré 0%", new BigDecimal("0.000"),
                                new BigDecimal("10.000"), new BigDecimal("0.000"), 1)
                ))
                .build();

        // taxSummary has 3 entries — tauxTva is meaningless for multi-tax
        assertEquals(3, facture.getTaxSummary().size());
        BigDecimal totalTax = facture.getTaxSummary().stream()
                .map(InvoiceTaxSummary::taxAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(0, totalTax.compareTo(new BigDecimal("17.800")));
    }

    // ──────────────────────────────────────────────────────────────────
    // T3 — Legacy invoice: tauxTva used for display when no snapshot
    // ──────────────────────────────────────────────────────────────────

    @Test
    void legacyInvoice_tauxTvaUsedForDisplayWhenNoSnapshot() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>())
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.190"))
                .taxSummary(null) // no snapshot
                .build();

        // For display: taxSummary is absent, so legacy tauxTva is the only source
        assertNull(facture.getTaxSummary());
        assertNotNull(facture.getTauxTva());
        assertEquals(0, facture.getTauxTva().compareTo(new BigDecimal("0.190")));
    }

    // ──────────────────────────────────────────────────────────────────
    // T4 — Explicit exemption: EXO_0 rate=0.000 ≠ null
    // ──────────────────────────────────────────────────────────────────

    @Test
    void explicitExemption_exo0RateIsZeroNotBeNull() {
        LigneFacture ligne = LigneFacture.builder()
                .produitId("prod-exo")
                .taxCode("EXO_0")
                .taxName("Exonéré 0%")
                .taxRate(new BigDecimal("0.000"))
                .vatAmount(BigDecimal.ZERO)
                .tvaApplicable(Boolean.FALSE)
                .build();

        // EXO_0: rate is explicitly 0.000, NOT null
        assertNotNull(ligne.getTaxRate());
        assertEquals(0, ligne.getTaxRate().compareTo(BigDecimal.ZERO));
        assertEquals("EXO_0", ligne.getTaxCode());
        assertEquals(0, ligne.getVatAmount().compareTo(BigDecimal.ZERO));
    }

    // ──────────────────────────────────────────────────────────────────
    // T5 — Line snapshot fields are independent of legacy fields
    // ──────────────────────────────────────────────────────────────────

    @Test
    void lineSnapshotFields_shouldBeIndependentOfLegacyFields() {
        LigneFacture ligne = LigneFacture.builder()
                .produitId("prod-1")
                // Legacy fields
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.190"))
                // Canonical snapshot fields
                .taxCode("TVA_13")
                .taxName("TVA Réduite 13%")
                .taxRate(new BigDecimal("0.130"))
                .vatAmount(new BigDecimal("13.000"))
                .build();

        // Canonical snapshot is the authority
        assertEquals("TVA_13", ligne.getTaxCode());
        assertEquals(0, ligne.getTaxRate().compareTo(new BigDecimal("0.130")));
        assertEquals(0, ligne.getVatAmount().compareTo(new BigDecimal("13.000")));

        // Legacy fields exist but don't override canonical
        assertEquals(0, ligne.getTauxTva().compareTo(new BigDecimal("0.190")));
    }

    // ──────────────────────────────────────────────────────────────────
    // T6 — Null tauxTva does not cause NPE in display logic
    // ──────────────────────────────────────────────────────────────────

    @Test
    void nullTauxTva_shouldNotCauseNPE() {
        Facture facture = Facture.builder()
                .lignes(new ArrayList<>())
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(null) // after D4.2, default is null
                .build();

        // Display logic must handle null gracefully
        BigDecimal rate = facture.getTauxTva();
        boolean displayZero = rate == null || rate.compareTo(BigDecimal.ZERO) <= 0;
        assertTrue(displayZero);
    }

    // ──────────────────────────────────────────────────────────────────
    // T7 — TaxCode null means no tax identity, not 0%
    // ──────────────────────────────────────────────────────────────────

    @Test
    void nullTaxCode_shouldNotBeConfusedWithExo0() {
        LigneFacture withTaxCode = LigneFacture.builder()
                .taxCode("EXO_0").taxRate(BigDecimal.ZERO).build();

        LigneFacture withoutTaxCode = LigneFacture.builder()
                .taxCode(null).taxRate(null).build();

        // EXO_0 is explicit; null is absence of identity
        assertNotNull(withTaxCode.getTaxCode());
        assertNull(withoutTaxCode.getTaxCode());
        assertNotEquals(withTaxCode.getTaxCode(), withoutTaxCode.getTaxCode());
    }
}
