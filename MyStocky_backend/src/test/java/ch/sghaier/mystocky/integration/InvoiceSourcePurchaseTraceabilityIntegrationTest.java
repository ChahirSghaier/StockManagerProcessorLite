package ch.sghaier.mystocky.integration;

import ch.sghaier.mystocky.config.JpaConfig;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.entity.InvoicePaymentJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import ch.sghaier.mystocky.domain.entity.PaymentLedgerJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPaymentLedgerRepository;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.entities.facture.PaiementFacture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(classes = InvoiceSourcePurchaseTraceabilityIntegrationTest.TestConfig.class)
@ActiveProfiles("jpa")
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:sqlite:file:source_purchase_traceability?mode=memory&cache=shared",
    "spring.datasource.driver-class-name=org.sqlite.JDBC",
    "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.sql.init.mode=never"
})
class InvoiceSourcePurchaseTraceabilityIntegrationTest {

    @SpringBootConfiguration
    @EnableAutoConfiguration
    @Import(JpaConfig.class)
    static class TestConfig { }

    @Autowired
    private JpaInvoiceRepository jpaInvoiceRepository;

    @Autowired
    private JpaInvoiceLineRepository jpaInvoiceLineRepository;

    @Autowired
    private JpaInvoicePaymentRepository jpaInvoicePaymentRepository;

    @Autowired
    private JpaInvoiceReturnRepository jpaInvoiceReturnRepository;

    @Autowired
    private JpaPaymentLedgerRepository jpaPaymentLedgerRepository;

    @PersistenceContext
    private EntityManager entityManager;

    @Test
    @Transactional
    void sourcePurchaseInvoiceIdSurvivesPersistAndReload() {
        LigneFacture ligne = LigneFacture.builder()
                .produitId("prod-1")
                .nomProduit("Produit trace")
                .quantite(2d)
                .unite("piece")
                .prixUnitaire(new BigDecimal("11.90"))
                .sousTotal(new BigDecimal("23.80"))
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.19"))
                .prixTtcSaisi(Boolean.TRUE)
                .sourcePurchaseInvoiceId("purchase-777")
                .prixUnitHT(new BigDecimal("10.00"))
                .grossHT(new BigDecimal("20.00"))
                .netHT(new BigDecimal("20.00"))
                .vatAmount(new BigDecimal("3.80"))
                .totalTTC(new BigDecimal("23.80"))
                .build();

        InvoiceJpa invoiceJpa = new InvoiceJpa();
        invoiceJpa.setId("INV-TRACE-1");
        invoiceJpa.setType("VENTE");
        invoiceJpa.setNature("VENTE");
        invoiceJpa.setNumeroFacture("FAC-TRACE-1");
        invoiceJpa.setDateEmission(LocalDateTime.now());
        invoiceJpa.setDateCreation(LocalDateTime.now());
        invoiceJpa.setMontantTtc(23.80);
        jpaInvoiceRepository.saveAndFlush(invoiceJpa);

        List<InvoiceLineJpa> lineJpas = new InvoiceMapper().toLineJpas(invoiceJpa, List.of(ligne));
        jpaInvoiceLineRepository.saveAllAndFlush(lineJpas);
        jpaInvoiceLineRepository.flush();

        List<InvoiceLineJpa> reloaded = jpaInvoiceLineRepository.findByInvoice_Id("INV-TRACE-1");
        assertEquals(1, reloaded.size());
        assertEquals("purchase-777", reloaded.get(0).getSourcePurchaseInvoiceId());

        LigneFacture restored = new InvoiceMapper().toLigneFactures("INV-TRACE-1", reloaded).get(0);
        assertEquals("purchase-777", restored.getSourcePurchaseInvoiceId());
    }

    @Test
    @Transactional
    void sourcePurchaseInvoiceIdStaysNullWhenUnset() {
        LigneFacture ligne = LigneFacture.builder()
                .produitId("prod-2")
                .nomProduit("Produit sans source")
                .quantite(1d)
                .unite("piece")
                .prixUnitaire(new BigDecimal("5.00"))
                .sousTotal(new BigDecimal("5.00"))
                .tvaApplicable(Boolean.FALSE)
                .tauxTva(BigDecimal.ZERO)
                .prixTtcSaisi(Boolean.TRUE)
                .prixUnitHT(new BigDecimal("5.00"))
                .grossHT(new BigDecimal("5.00"))
                .netHT(new BigDecimal("5.00"))
                .vatAmount(BigDecimal.ZERO)
                .totalTTC(new BigDecimal("5.00"))
                .build();

        InvoiceJpa invoiceJpa = new InvoiceJpa();
        invoiceJpa.setId("INV-TRACE-2");
        invoiceJpa.setType("VENTE");
        invoiceJpa.setNature("VENTE");
        invoiceJpa.setNumeroFacture("FAC-TRACE-2");
        invoiceJpa.setDateEmission(LocalDateTime.now());
        invoiceJpa.setDateCreation(LocalDateTime.now());
        invoiceJpa.setMontantTtc(5.00);
        jpaInvoiceRepository.saveAndFlush(invoiceJpa);

        List<InvoiceLineJpa> lineJpas = new InvoiceMapper().toLineJpas(invoiceJpa, List.of(ligne));
        jpaInvoiceLineRepository.saveAllAndFlush(lineJpas);
        jpaInvoiceLineRepository.flush();

        List<InvoiceLineJpa> reloaded = jpaInvoiceLineRepository.findByInvoice_Id("INV-TRACE-2");
        assertEquals(1, reloaded.size());
        assertNull(reloaded.get(0).getSourcePurchaseInvoiceId());
    }

    @Test
    @Transactional
    void invoiceFinancialSnapshotsSurviveSqlitePersistAndReloadAtTndScale() {
        InvoiceMapper mapper = new InvoiceMapper();
        Facture invoice = Facture.builder()
                .id("INV-FINANCIAL-ROUNDTRIP")
                .type(TypeFacture.VENTE)
                .numeroFacture("FAC-FINANCIAL-ROUNDTRIP")
                .dateEmission(java.time.LocalDate.now())
                .montantHT(new BigDecimal("9007199254740.993"))
                .tva(new BigDecimal("1.234"))
                .montantTTC(new BigDecimal("9007199254742.227"))
                .remiseGlobale(new BigDecimal("0.001"))
                .montantPaye(new BigDecimal("1.002"))
                .taxSummary(List.of(new InvoiceTaxSummary(
                        "TVA_19",
                        "TVA Normale 19%",
                        new BigDecimal("0.190"),
                        new BigDecimal("9007199254740.993"),
                        new BigDecimal("1.234"),
                        1
                )))
                .lignes(List.of(LigneFacture.builder()
                        .produitId("prod-financial-roundtrip")
                        .nomProduit("Ligne de test")
                        .quantite(1d)
                        .unite("piece")
                        .prixUnitaire(new BigDecimal("9007199254742.227"))
                        .sousTotal(new BigDecimal("9007199254740.993"))
                        .tvaApplicable(Boolean.TRUE)
                        .tauxTva(new BigDecimal("0.190"))
                        .prixTtcSaisi(Boolean.TRUE)
                        .taxCode("TVA_19")
                        .taxName("TVA Normale 19%")
                        .taxRate(new BigDecimal("0.190"))
                        .taxIncludedInPrice(Boolean.TRUE)
                        .prixUnitHT(new BigDecimal("9007199254740.993"))
                        .grossHT(new BigDecimal("9007199254740.993"))
                        .netHT(new BigDecimal("9007199254740.993"))
                        .vatAmount(new BigDecimal("1.234"))
                        .totalTTC(new BigDecimal("9007199254742.227"))
                        .build()))
                .build();

        InvoiceJpa invoiceJpa = mapper.toInvoiceJpa(invoice);
        jpaInvoiceRepository.saveAndFlush(invoiceJpa);
        jpaInvoiceLineRepository.saveAllAndFlush(mapper.toLineJpas(invoiceJpa, invoice.getLignes()));

        entityManager.clear();
        InvoiceJpa reloadedInvoice = jpaInvoiceRepository.findById(invoice.getId()).orElseThrow();
        List<InvoiceLineJpa> reloadedLines = jpaInvoiceLineRepository.findByInvoice_Id(invoice.getId());
        Facture reloaded = mapper.toFacture(reloadedInvoice, reloadedLines, List.of(), List.of());

        assertEquals(0, new BigDecimal("9007199254740.993").compareTo(reloaded.getMontantHT()));
        assertEquals(0, new BigDecimal("1.234").compareTo(reloaded.getTva()));
        assertEquals(0, new BigDecimal("9007199254742.227").compareTo(reloaded.getMontantTTC()));
        assertEquals(0, new BigDecimal("0.001").compareTo(reloaded.getRemiseGlobale()));
        assertEquals(0, new BigDecimal("1.002").compareTo(reloaded.getMontantPaye()));
        assertEquals(0, new BigDecimal("9007199254741.224").compareTo(reloaded.getResteAPayer()));
        assertEquals(0, new BigDecimal("9007199254742.227")
                .compareTo(reloaded.getLignes().get(0).getPrixUnitaire()));
        assertEquals(0, new BigDecimal("9007199254740.993")
                .compareTo(reloaded.getLignes().get(0).getSousTotal()));
        assertEquals(0, new BigDecimal("9007199254740.993").compareTo(reloaded.getLignes().get(0).getNetHT()));
        assertEquals(0, new BigDecimal("1.234").compareTo(reloaded.getLignes().get(0).getVatAmount()));
        assertEquals(0, new BigDecimal("9007199254742.227").compareTo(reloaded.getLignes().get(0).getTotalTTC()));
        assertEquals(1, reloaded.getTaxSummary().get(0).lineCount());
        assertEquals(0, new BigDecimal("9007199254740.993").compareTo(reloaded.getTaxSummary().get(0).taxableBase()));
        assertEquals(0, new BigDecimal("1.234").compareTo(reloaded.getTaxSummary().get(0).taxAmount()));
    }

    @Test
    @Transactional
    void paymentRefundAndReturnSnapshotsKeepExactLargeAmountsAfterSqliteReload() {
        InvoiceMapper mapper = new InvoiceMapper();
        BigDecimal largeAmount = new BigDecimal("9007199254740993.001");
        LocalDateTime recordedAt = LocalDateTime.now();
        Facture invoice = Facture.builder()
                .id("INV-PAYMENT-RETURN-ROUNDTRIP")
                .type(TypeFacture.VENTE)
                .numeroFacture("FAC-PAYMENT-RETURN-ROUNDTRIP")
                .dateEmission(java.time.LocalDate.now())
                .montantHT(largeAmount)
                .tva(BigDecimal.ZERO)
                .montantTTC(largeAmount)
                .montantPaye(largeAmount)
                .historiquePaiements(List.of(PaiementFacture.builder()
                        .userId("cashier")
                        .modePaiement(ModePaiement.ESPECES)
                        .montant(largeAmount)
                        .datePaiement(recordedAt)
                        .cumulPaye(largeAmount)
                        .resteApresPaiement(new BigDecimal("0.001"))
                        .montantRecu(largeAmount)
                        .montantRendu(new BigDecimal("0.001"))
                        .build()))
                .historiqueRetours(List.of(RetourFacture.builder()
                        .id("return-exact-roundtrip")
                        .produitId("prod-exact-roundtrip")
                        .nomProduit("Return amount precision")
                        .unite("piece")
                        .quantite(1d)
                        .prixUnitaire(largeAmount)
                        .montantHtRetour(new BigDecimal("9007199254740992.001"))
                        .montantTvaRetour(new BigDecimal("1.000"))
                        .montantTtcRetour(largeAmount)
                        .tvaApplicable(Boolean.TRUE)
                        .tauxTva(new BigDecimal("0.190"))
                        .prixTtcSaisi(Boolean.TRUE)
                        .montantAvoir(new BigDecimal("0.001"))
                        .dateRetour(recordedAt)
                        .actif(Boolean.TRUE)
                        .build()))
                .build();

        InvoiceJpa invoiceJpa = mapper.toInvoiceJpa(invoice);
        jpaInvoiceRepository.saveAndFlush(invoiceJpa);
        jpaInvoicePaymentRepository.saveAllAndFlush(mapper.toPaymentJpas(invoiceJpa, invoice.getHistoriquePaiements()));
        jpaInvoiceReturnRepository.saveAllAndFlush(mapper.toReturnJpas(invoiceJpa, invoice.getHistoriqueRetours()));

        PaymentLedgerJpa ledger = new PaymentLedgerJpa();
        ledger.setInvoice(invoiceJpa);
        ledger.setAmount(largeAmount.negate());
        ledger.setAmountExact(largeAmount.negate().toPlainString());
        ledger.setMethod(ModePaiement.ESPECES.name());
        ledger.setStatus("PAYEE");
        ledger.setOperationType("REFUND");
        ledger.setCreatedAt(recordedAt);
        jpaPaymentLedgerRepository.saveAndFlush(ledger);

        entityManager.clear();
        InvoiceJpa reloadedInvoice = jpaInvoiceRepository.findById(invoice.getId()).orElseThrow();
        List<InvoicePaymentJpa> payments = jpaInvoicePaymentRepository.findByInvoice_Id(invoice.getId());
        List<InvoiceReturnJpa> returns = jpaInvoiceReturnRepository.findByInvoice_Id(invoice.getId());
        PaymentLedgerJpa reloadedLedger = jpaPaymentLedgerRepository
                .findByInvoice_IdAndOperationTypeOrderByCreatedAtAsc(invoice.getId(), "REFUND").get(0);

        Facture reloaded = mapper.toFacture(reloadedInvoice, List.of(), payments, returns);
        assertEquals(0, largeAmount.compareTo(reloaded.getHistoriquePaiements().get(0).getMontant()));
        assertEquals(0, largeAmount.compareTo(reloaded.getHistoriquePaiements().get(0).getCumulPaye()));
        assertEquals(0, new BigDecimal("0.001")
                .compareTo(reloaded.getHistoriquePaiements().get(0).getMontantRendu()));
        assertEquals(0, largeAmount.compareTo(reloaded.getHistoriqueRetours().get(0).getPrixUnitaire()));
        assertEquals(0, largeAmount.compareTo(reloaded.getHistoriqueRetours().get(0).getMontantTtcRetour()));
        assertEquals(0, new BigDecimal("0.001")
                .compareTo(reloaded.getHistoriqueRetours().get(0).getMontantAvoir()));
        assertEquals(0, largeAmount.negate().compareTo(reloadedLedger.resolvedAmount()));
    }

    @Test
    @Transactional
    void addingPaymentDoesNotBackfillHistoricalInvoicePaymentOrReturnSnapshots() {
        InvoiceMapper mapper = new InvoiceMapper();
        InvoiceJpa legacyInvoice = new InvoiceJpa();
        legacyInvoice.setId("INV-LEGACY-PAYMENT-UPDATE");
        legacyInvoice.setType("VENTE");
        legacyInvoice.setNature("VENTE");
        legacyInvoice.setNumeroFacture("FAC-LEGACY-PAYMENT-UPDATE");
        legacyInvoice.setDateEmission(LocalDateTime.now());
        legacyInvoice.setDateCreation(LocalDateTime.now());
        legacyInvoice.setMontantTtc(100.0);
        legacyInvoice.setMontantPaye(1.25);
        legacyInvoice.setStatut("PARTIELLEMENT_PAYEE");
        jpaInvoiceRepository.saveAndFlush(legacyInvoice);

        InvoicePaymentJpa oldPayment = new InvoicePaymentJpa();
        oldPayment.setInvoice(legacyInvoice);
        oldPayment.setMontant(1.25);
        oldPayment.setCumulPaye(1.25);
        oldPayment.setResteApresPaiement(98.75);
        oldPayment.setModePaiement(ModePaiement.ESPECES.name());
        oldPayment.setDatePaiement(LocalDateTime.now());
        jpaInvoicePaymentRepository.saveAndFlush(oldPayment);

        InvoiceReturnJpa oldReturn = new InvoiceReturnJpa();
        oldReturn.setInvoice(legacyInvoice);
        oldReturn.setReturnId("legacy-return");
        oldReturn.setMontantTtcRetour(0.50);
        oldReturn.setActif(Boolean.TRUE);
        oldReturn.setDateRetour(LocalDateTime.now());
        jpaInvoiceReturnRepository.saveAndFlush(oldReturn);

        entityManager.clear();
        InvoiceJpa loadedInvoice = jpaInvoiceRepository.findById(legacyInvoice.getId()).orElseThrow();
        Facture loaded = mapper.toFacture(
                loadedInvoice,
                List.of(),
                jpaInvoicePaymentRepository.findByInvoice_Id(legacyInvoice.getId()),
                jpaInvoiceReturnRepository.findByInvoice_Id(legacyInvoice.getId()));
        assertTrue(loaded.isLegacyFinancialSnapshot());
        assertTrue(loaded.isLegacyPaidSnapshot());
        assertTrue(loaded.getHistoriquePaiements().get(0).isLegacyFinancialSnapshot());
        assertTrue(loaded.getHistoriqueRetours().get(0).isLegacyFinancialSnapshot());

        loaded.enregistrerPaiement("cashier", ModePaiement.ESPECES, new BigDecimal("12.345"));
        InvoiceJpa rewritten = mapper.toInvoiceJpa(loaded);
        List<InvoicePaymentJpa> rewrittenPayments = mapper.toPaymentJpas(rewritten, loaded.getHistoriquePaiements());
        List<InvoiceReturnJpa> rewrittenReturns = mapper.toReturnJpas(rewritten, loaded.getHistoriqueRetours());

        assertNull(rewritten.getMontantTtcExact());
        assertNull(rewritten.getMontantPayeExact());
        assertNull(rewrittenPayments.get(0).getMontantExact());
        assertEquals("12.345", rewrittenPayments.get(1).getMontantExact());
        assertNull(rewrittenPayments.get(1).getCumulPayeExact());
        assertNull(rewrittenPayments.get(1).getResteApresPaiementExact());
        assertNull(rewrittenReturns.get(0).getMontantTtcRetourExact());
    }
}
