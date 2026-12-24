package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.services.pos.PosSessionValidator;
import ch.sghaier.mystocky.services.produit.IStockService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.same;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Contrat financier vente (S11.4, contrat v1.1) : snapshots de ligne figes,
 * immutabilite post-validation (D1), TVA resolue brouillon-only (D3),
 * ligne jamais mutatee par les retours (D6), avoir minimal (D7).
 */
@ExtendWith(MockitoExtension.class)
@org.mockito.junit.jupiter.MockitoSettings(strictness = org.mockito.quality.Strictness.LENIENT)
class SaleFinancialContractTest {

    @Mock
    private FactureProcessorFactory processorFactory;
    @Mock
    private FactureAdapterService adapterService;
    @Mock
    private FactureNumberingService factureNumberingService;
    @Mock
    private FactureDigitalSignatureService factureDigitalSignatureService;
    @Mock
    private FacturePurchaseProductService facturePurchaseProductService;
    @Mock
    private IStockService stockService;
    @Mock
    private ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade stockWorkflowFacade;
    @Mock
    private ch.sghaier.mystocky.services.produit.DefaultLocationResolver defaultLocationResolver;
    @Mock
    private ch.sghaier.mystocky.services.stock.SalesStockLocationResolver salesStockLocationResolver;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository stockLocationRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private ch.sghaier.mystocky.services.CompanyConfigService companyConfigService;
    @Mock
    private FactureProcessor factureProcessor;
    @Mock
    private PosSessionValidator posSessionValidator;
    @Mock
    private AgentDailySessionService dailySessionService;
    @Mock
    private CurrentUserProvider currentUserProvider;
    @Mock
    private IdempotencyService idempotencyService;
    @Mock
    private InvoiceWriteService invoiceWriteService;
    @Mock
    private InvoiceSupplierResolver invoiceSupplierResolver;
    @Mock
    private FactureRepository factureRepository;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaPaymentLedgerRepository paymentLedgerRepository;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository jpaInvoiceRepository;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository jpaInvoiceLineRepository;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaProductRepository jpaProductRepository;
    @Mock
    private org.springframework.context.MessageSource messageSource;
    @Mock
    private ch.sghaier.mystocky.services.AuditService auditService;
    @Mock
    private InvoiceLineUnitEnrichmentService invoiceLineUnitEnrichmentService;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository companySettingsRepository;

    @Spy
    private InvoiceMapper invoiceMapper = new InvoiceMapper();
    private FactureTotalsService factureTotalsService;

    private FactureTaxService factureTaxService;
    private InvoiceWorkflowSupport invoiceWorkflowSupport;
    private InvoicePaymentService invoicePaymentService;
    private InvoiceReturnService invoiceReturnService;
    private InvoiceCommandService invoiceCommandService;

    @BeforeEach
    void setUp() {
        when(companySettingsRepository.findAll()).thenReturn(List.of());
        ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry registry = new ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry();
        ch.sghaier.mystocky.fiscal.tax.TaxApplicationService realTaxService = new ch.sghaier.mystocky.fiscal.tax.TaxApplicationService(registry, companySettingsRepository);
        factureTotalsService = org.mockito.Mockito.spy(new FactureTotalsService(realTaxService));
        factureTaxService = new FactureTaxService(jpaProductRepository, realTaxService);
        invoiceWorkflowSupport = new InvoiceWorkflowSupport(factureDigitalSignatureService);
        invoicePaymentService = new InvoicePaymentService(
                invoiceWriteService,
                processorFactory,
                factureTotalsService,
                factureTaxService,
                notificationService,
                new PaiementValidationPolicy(),
                facturePurchaseProductService,
                invoiceWorkflowSupport,
                posSessionValidator,
                dailySessionService,
                idempotencyService,
                paymentLedgerRepository,
                jpaInvoiceRepository,
                jpaInvoiceLineRepository,
                jpaInvoicePaymentRepository,
                jpaInvoiceReturnRepository,
                invoiceMapper,
                companyConfigService
        );
        invoiceReturnService = new InvoiceReturnService(
                invoiceWriteService,
                factureTotalsService,
                factureTaxService,
                stockWorkflowFacade,
                notificationService,
                invoiceWorkflowSupport,
                dailySessionService,
                jpaInvoiceRepository,
                jpaInvoiceLineRepository,
                jpaInvoicePaymentRepository,
                jpaInvoiceReturnRepository,
                invoiceMapper,
                salesStockLocationResolver,
                stockLocationRepository,
                companyConfigService,
                mock(ch.sghaier.mystocky.sales.application.invoice.PurchaseInvoiceReturnService.class),
                mock(ch.sghaier.mystocky.returns.internal.InvoiceReturnStockLinkService.class)
        );
        invoiceCommandService = new InvoiceCommandService(
                factureRepository,
                processorFactory,
                adapterService,
                factureTotalsService,
                factureTaxService,
                factureNumberingService,
                invoiceWorkflowSupport,
                messageSource,
                invoicePaymentService,
                invoiceReturnService,
                dailySessionService,
                currentUserProvider,
                invoiceWriteService,
                new ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockAdapter(stockWorkflowFacade, defaultLocationResolver, salesStockLocationResolver, stockLocationRepository),
                invoiceSupplierResolver,
                mock(InvoiceCustomerResolver.class)
        );

        when(messageSource.getMessage(eq("invoice.validated"), any(), anyString(), any()))
                .thenReturn("Facture validee et figee");
        when(messageSource.getMessage(eq("invoice.cancelled"), any(), anyString(), any()))
                .thenReturn("Facture annulee");
        when(messageSource.getMessage(eq("invoice.already_paid"), any(), anyString(), any()))
                .thenReturn("Facture reglee");
    }

    private void mockJpaLoadFacture(Facture facture) {
        ch.sghaier.mystocky.domain.entity.InvoiceJpa invoiceJpa = mock(ch.sghaier.mystocky.domain.entity.InvoiceJpa.class);
        when(invoiceJpa.getId()).thenReturn(facture.getId());
        when(jpaInvoiceRepository.findById(facture.getId())).thenReturn(Optional.of(invoiceJpa));
        when(jpaInvoiceLineRepository.findByInvoice_Id(facture.getId())).thenReturn(java.util.List.of());
        when(jpaInvoicePaymentRepository.findByInvoice_Id(facture.getId())).thenReturn(java.util.List.of());
        when(jpaInvoiceReturnRepository.findByInvoice_Id(facture.getId())).thenReturn(java.util.List.of());
        when(invoiceMapper.toFacture(same(invoiceJpa), anyList(), anyList(), anyList())).thenReturn(facture);
        when(factureRepository.findById(facture.getId())).thenReturn(Optional.of(facture));
    }

    // ─── D1 : validation = bascule d'immutabilite ───

    @Test
    void validatedInvoiceShouldRejectLineAdditionAndRemoval() {
        Facture facture = salesFacture("fact-d1", "FAC-D1", 2d, new BigDecimal("10.00"), FactureStatus.VALIDEE);
        mockJpaLoadFacture(facture);

        LigneFactureRequest request = LigneFactureRequest.builder()
                .produitId("prod-2")
                .nomProduit("Autre")
                .quantite(1d)
                .unite("piece")
                .prixUnitaire(new BigDecimal("5.00"))
                .build();

        ConflictException addEx = assertThrows(
                ConflictException.class,
                () -> invoiceCommandService.ajouterLigne("fact-d1", request, "agent-user")
        );
        assertTrue(addEx.getMessage().contains("figee") || addEx.getMessage().contains("validee"));

        ConflictException removeEx = assertThrows(
                ConflictException.class,
                () -> invoiceCommandService.supprimerLigne("fact-d1", 0, "agent-user")
        );
        assertNotNull(removeEx);
        verify(invoiceWriteService, never()).writeInvoice(any());
    }

    @Test
    void pendingInvoiceShouldRemainEditable() {
        Facture facture = salesFacture("fact-d1b", "FAC-D1B", 2d, new BigDecimal("10.00"), FactureStatus.EN_ATTENTE);
        mockJpaLoadFacture(facture);

        LigneFactureRequest request = LigneFactureRequest.builder()
                .produitId("prod-2")
                .nomProduit("Autre")
                .quantite(1d)
                .unite("piece")
                .prixUnitaire(new BigDecimal("5.00"))
                .build();

        invoiceCommandService.ajouterLigne("fact-d1b", request, "agent-user");

        assertEquals(2, facture.getLignes().size());
        verify(invoiceWriteService).writeInvoice(facture);
    }

    // ─── D3 : TVA resolue brouillon-only, jamais apres validation ───

    @Test
    void taxResolutionShouldBeSkippedForValidatedInvoice() {
        Facture facture = salesFacture("fact-d3", "FAC-D3", 2d, new BigDecimal("10.00"), FactureStatus.VALIDEE);
        mockProductTaxRate("prod-1", new BigDecimal("0.07"));

        factureTaxService.prepareForPersistedFacture(facture);

        assertEquals(0, facture.getLignes().get(0).getTauxTva().compareTo(new BigDecimal("0.19")));
        assertEquals(Boolean.TRUE, facture.getLignes().get(0).getTvaApplicable());
        verify(jpaProductRepository, never()).findById(anyString());
    }

    @Test
    void taxResolutionShouldApplyForPendingInvoice() {
        Facture facture = salesFacture("fact-d3b", "FAC-D3B", 2d, new BigDecimal("10.00"), FactureStatus.EN_ATTENTE);
        mockProductTaxRate("prod-1", new BigDecimal("0.07"));

        factureTaxService.prepareForPersistedFacture(facture);

        assertEquals(0, facture.getLignes().get(0).getTauxTva().compareTo(new BigDecimal("0.07")));
        verify(jpaProductRepository).findById("prod-1");
    }

    // ─── D6 : ligne figee, garde cumulee sur les retours ───

    @Test
    void returnShouldKeepLineFrozenAndEnforceCumulativeGuard() {
        Facture facture = salesFacture("fact-d6", "FAC-D6", 5d, new BigDecimal("5.00"), FactureStatus.VALIDEE);
        facture.getLignes().get(0).setLocalisation("MAGASIN");
        mockJpaLoadFacture(facture);

        invoiceReturnService.enregistrerRetour("fact-d6", retourRequest(3d), "agent-user");

        assertEquals(5d, facture.getLignes().get(0).getQuantite());
        assertEquals(1, facture.getHistoriqueRetours().size());
        assertEquals(0, facture.getLignes().get(0).getSousTotal().compareTo(new BigDecimal("25.00")));

        ConflictException overGuard = assertThrows(
                ConflictException.class,
                () -> invoiceReturnService.enregistrerRetour("fact-d6", retourRequest(3d), "agent-user")
        );
        assertTrue(overGuard.getMessage().contains("depasse la quantite vendue"));
        assertEquals(1, facture.getHistoriqueRetours().size());

        invoiceReturnService.enregistrerRetour("fact-d6", retourRequest(2d), "agent-user");
        assertEquals(2, facture.getHistoriqueRetours().size());
        assertEquals(5d, facture.getLignes().get(0).getQuantite());
        verify(stockWorkflowFacade, never()).entry(any());
    }

    @Test
    void returnCancellationShouldNotRestoreSalesLine() {
        Facture facture = salesFacture("fact-d6b", "FAC-D6B", 8d, new BigDecimal("5.00"), FactureStatus.VALIDEE);
        facture.getLignes().get(0).setLocalisation("MAGASIN");
        facture.setHistoriqueRetours(new ArrayList<>(List.of(
                RetourFacture.builder()
                        .id("ret-1")
                        .produitId("prod-1")
                        .nomProduit("Produit Vente")
                        .unite("piece")
                        .quantite(2d)
                        .localisation("MAGASIN")
                        .prixUnitaire(new BigDecimal("5.00"))
                        .montantHtRetour(new BigDecimal("10.00"))
                        .montantTvaRetour(new BigDecimal("1.90"))
                        .montantTtcRetour(new BigDecimal("11.90"))
                        .montantAvoir(BigDecimal.ZERO)
                        .actif(true)
                        .build()
        )));
        mockJpaLoadFacture(facture);

        invoiceReturnService.annulerRetour("fact-d6b", "ret-1", "Correction", "agent-user");

        assertEquals(8d, facture.getLignes().get(0).getQuantite());
        assertFalse(Boolean.TRUE.equals(facture.getHistoriqueRetours().get(0).getActif()));
    }

    // ─── D7 : avoir minimal sur valeur finale figee ───

    @Test
    void avoirShouldBeBasedOnFrozenTtcMinusActiveReturns() {
        Facture facture = salesFacture("fact-d7", "FAC-D7", 10d, new BigDecimal("5.00"), FactureStatus.PAYEE);
        facture.setMontantPaye(new BigDecimal("55.00"));
        facture.getLignes().get(0).setLocalisation("MAGASIN");
        mockJpaLoadFacture(facture);

        invoiceReturnService.enregistrerRetour("fact-d7", retourRequest(4d), "agent-user");

        RetourFacture retour = facture.getHistoriqueRetours().get(0);
        assertNotNull(retour.getAvoirNumero());
        assertEquals(0, retour.getMontantAvoir().compareTo(new BigDecimal("19.30")));
        assertEquals(0, retour.getMontantTtcRetour().compareTo(new BigDecimal("23.80")));
        assertEquals(FactureStatus.PAYEE, facture.getStatut());
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("59.50")));
        assertEquals(10d, facture.getLignes().get(0).getQuantite());
    }

    @Test
    void successiveReturnsIssueOnlyIncrementalCreditsAndDoNotRecordRefunds() {
        Facture facture = salesFacture("fact-return-credit", "FAC-RETURN-CREDIT", 10d,
                new BigDecimal("5.00"), FactureStatus.PAYEE);
        facture.setMontantPaye(new BigDecimal("59.500"));
        facture.getLignes().get(0).setLocalisation("MAGASIN");
        mockJpaLoadFacture(facture);

        invoiceReturnService.enregistrerRetour("fact-return-credit", retourRequest(2d), "agent-user");
        invoiceReturnService.enregistrerRetour("fact-return-credit", retourRequest(3d), "agent-user");

        List<RetourFacture> returns = facture.getHistoriqueRetours();
        assertEquals(2, returns.size());
        assertEquals(0, new BigDecimal("11.900").compareTo(returns.get(0).getMontantAvoir()));
        assertEquals(0, new BigDecimal("17.850").compareTo(returns.get(1).getMontantAvoir()));
        assertEquals(0, new BigDecimal("29.750").compareTo(returns.stream()
                .map(RetourFacture::getMontantAvoir)
                .reduce(BigDecimal.ZERO, BigDecimal::add)));
        assertEquals(0, BigDecimal.ZERO.compareTo(facture.totalRefunded()));
    }

    @Test
    void returnAmountsAreRoundedAtTndMillimeFromTtcPrices() {
        Facture facture = salesFacture("fact-return-rounding", "FAC-RETURN-ROUNDING", 1d,
                new BigDecimal("1.005"), FactureStatus.VALIDEE);
        LigneFacture line = facture.getLignes().get(0);
        line.setLocalisation("MAGASIN");
        line.setPrixTtcSaisi(Boolean.TRUE);
        mockJpaLoadFacture(facture);

        invoiceReturnService.enregistrerRetour("fact-return-rounding", retourRequest(0.333), "agent-user");

        RetourFacture retour = facture.getHistoriqueRetours().get(0);
        assertEquals(0, new BigDecimal("0.282").compareTo(retour.getMontantHtRetour()));
        assertEquals(0, new BigDecimal("0.053").compareTo(retour.getMontantTvaRetour()));
        assertEquals(0, new BigDecimal("0.335").compareTo(retour.getMontantTtcRetour()));
        assertEquals(3, retour.getMontantHtRetour().scale());
        assertEquals(3, retour.getMontantTvaRetour().scale());
        assertEquals(3, retour.getMontantTtcRetour().scale());
    }

    // ─── Round-trip mapping : snapshots persistes et relus a l'identique ───

    @Test
    void invoiceMapperShouldRoundTripFinancialSnapshotFields() {
        LigneFacture ligne = LigneFacture.builder()
                .produitId("prod-1")
                .nomProduit("Produit")
                .quantite(3d)
                .unite("piece")
                .prixUnitaire(new BigDecimal("11.90"))
                .sousTotal(new BigDecimal("30.00"))
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.19"))
                .prixTtcSaisi(Boolean.TRUE)
                .prixUnitHT(new BigDecimal("10.00"))
                .grossHT(new BigDecimal("30.00"))
                .netHT(new BigDecimal("30.00"))
                .vatAmount(new BigDecimal("5.70"))
                .totalTTC(new BigDecimal("35.70"))
                .sourcePurchaseInvoiceId("purchase-777")
                .build();
        ch.sghaier.mystocky.domain.entity.InvoiceJpa invoiceJpa = mock(ch.sghaier.mystocky.domain.entity.InvoiceJpa.class);

        List<InvoiceLineJpa> jpas = invoiceMapper.toLineJpas(invoiceJpa, List.of(ligne));
        assertEquals(1, jpas.size());
        List<LigneFacture> restored = invoiceMapper.toLigneFactures("inv-1", jpas);

        LigneFacture back = restored.get(0);
        assertEquals(0, back.getPrixUnitHT().compareTo(new BigDecimal("10.00")));
        assertEquals(0, back.getGrossHT().compareTo(new BigDecimal("30.00")));
        assertEquals(0, back.getNetHT().compareTo(new BigDecimal("30.00")));
        assertEquals(0, back.getVatAmount().compareTo(new BigDecimal("5.70")));
        assertEquals(0, back.getTotalTTC().compareTo(new BigDecimal("35.70")));
        assertEquals(0, back.getSousTotal().compareTo(new BigDecimal("30.00")));
        assertTrue(Boolean.TRUE.equals(back.getPrixTtcSaisi()));
        assertEquals("purchase-777", back.getSourcePurchaseInvoiceId());
    }

    // ─── Chemin API : remise copiee depuis la requete et calculee ───

    @Test
    void adapterShouldComputeSnapshotFromRequest() {
        FactureAdapterService adapter = new FactureAdapterService(
                factureTotalsService,
                factureTaxService,
                invoiceLineUnitEnrichmentService
        );
        CreateFactureRequest request = CreateFactureRequest.builder()
                .numeroFacture("FAC-API-1")
                .dateEmission(LocalDate.now())
                .typeFacture(TypeFacture.VENTE)
                .lignes(List.of(
                        LigneFactureRequest.builder()
                                .produitId("prod-1")
                                .nomProduit("Produit")
                                .quantite(10d)
                                .unite("piece")
                                .prixUnitaire(new BigDecimal("10.00"))
                                .build()
                ))
                .build();

        Facture facture = adapter.toFacture(request, "agent-user");

        LigneFacture ligne = facture.getLignes().get(0);
        assertTrue(Boolean.TRUE.equals(ligne.getPrixTtcSaisi()));
        assertEquals(0, ligne.getPrixUnitHT().compareTo(new BigDecimal("8.403")));
        assertEquals(0, ligne.getGrossHT().compareTo(new BigDecimal("84.034")));
        assertEquals(0, ligne.getNetHT().compareTo(new BigDecimal("84.034")));
        assertEquals(0, ligne.getVatAmount().compareTo(new BigDecimal("15.966")));
        assertEquals(0, ligne.getTotalTTC().compareTo(new BigDecimal("100.000")));
        assertEquals(0, facture.getMontantTTC().compareTo(new BigDecimal("100.00")));
    }

    // ─── Remise supprimee S19.1 : les tests discount sont hors scope ───

    private Facture factureWithLine(LigneFacture ligne, String numero) {
        Facture facture = Facture.builder()
                .id("fact-remise-" + numero)
                .type(TypeFacture.VENTE)
                .numeroFacture(numero)
                .fournisseur("Client Test")
                .dateEmission(LocalDate.now())
                .statut(FactureStatus.EN_ATTENTE)
                .lignes(new ArrayList<>(List.of(ligne)))
                .historiqueRetours(new ArrayList<>())
                .montantPaye(BigDecimal.ZERO)
                .build();
        facture.recalculerMontants(new BigDecimal("0.19"));
        return facture;
    }

    private RetourFactureRequest retourRequest(Double quantite) {
        return RetourFactureRequest.builder()
                .produitId("prod-1")
                .unite("piece")
                .quantite(quantite)
                .localisation("MAGASIN")
                .motif("Retour client")
                .build();
    }

    private void mockProductTaxRate(String productId, BigDecimal rate) {
        ProductJpa product = mock(ProductJpa.class);
        when(product.getTauxTva()).thenReturn(rate);
        when(jpaProductRepository.findById(productId)).thenReturn(Optional.of(product));
    }

    private Facture salesFacture(String id, String numero, Double quantite, BigDecimal prixUnitaire, FactureStatus statut) {
        LigneFacture ligne = LigneFacture.builder()
                .produitId("prod-1")
                .nomProduit("Produit Vente")
                .quantite(quantite)
                .unite("piece")
                .prixUnitaire(prixUnitaire)
                .sousTotal(prixUnitaire.multiply(BigDecimal.valueOf(quantite)))
                .tvaApplicable(Boolean.TRUE)
                .tauxTva(new BigDecimal("0.19"))
                .prixTtcSaisi(Boolean.FALSE)
                .build();
        Facture facture = Facture.builder()
                .id(id)
                .type(TypeFacture.VENTE)
                .numeroFacture(numero)
                .fournisseur("Client Test")
                .dateEmission(LocalDate.now())
                .statut(statut)
                .lignes(new ArrayList<>(List.of(ligne)))
                .historiqueRetours(new ArrayList<>())
                .montantPaye(BigDecimal.ZERO)
                .build();
        facture.recalculerMontants(new BigDecimal("0.19"));
        facture.setStatut(statut);
        return facture;
    }
}
