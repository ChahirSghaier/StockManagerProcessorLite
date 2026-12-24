package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockAdapter;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;

import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.services.pos.PosSessionValidator;
import ch.sghaier.mystocky.services.produit.IStockService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;


import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockExitRequest;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.same;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.atLeastOnce;

@ExtendWith(MockitoExtension.class)
@org.mockito.junit.jupiter.MockitoSettings(strictness = org.mockito.quality.Strictness.LENIENT)
class FactureServiceTest {

    private static final String TEST_SUPPLIER_ID = "00000000-0000-0000-0000-000000000001";
    private static final InvoiceSupplierResolver.ResolvedSupplier TEST_SUPPLIER =
            new InvoiceSupplierResolver.ResolvedSupplier(TEST_SUPPLIER_ID, "Fournisseur Test");


    @Mock
    private FactureProcessorFactory processorFactory;
    @Mock
    private FactureAdapterService adapterService;
    @Mock
    private FactureTaxService factureTaxService;
    @Mock
    private IStockService stockService;
    @Mock
    private ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade stockWorkflowFacade;
    @Mock
    private DefaultLocationResolver defaultLocationResolver;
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
    private FacturePurchaseProductService facturePurchaseProductService;
    @Mock
    private FactureDigitalSignatureService factureDigitalSignatureService;
    @Mock
    private FactureNumberingService factureNumberingService;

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
    private ch.sghaier.mystocky.services.AuditService auditService;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository companySettingsRepository;
    @Spy
    private ch.sghaier.mystocky.mappers.InvoiceMapper invoiceMapper;
    private FactureTotalsService factureTotalsService;
    @Spy
    private PaiementValidationPolicy paiementValidationPolicy = new PaiementValidationPolicy();
    @Mock
    private org.springframework.context.MessageSource messageSource;

    private InvoiceWorkflowSupport invoiceWorkflowSupport;
    private InvoicePaymentService invoicePaymentService;
    private InvoiceReturnService invoiceReturnService;
    private InvoiceCommandService invoiceCommandService;
    private InvoiceQueryService invoiceQueryService;
    private FactureService factureService;

    private void mockJpaLoadFacture(Facture facture) {
        ch.sghaier.mystocky.domain.entity.InvoiceJpa invoiceJpa = mock(ch.sghaier.mystocky.domain.entity.InvoiceJpa.class);
        when(invoiceJpa.getId()).thenReturn(facture.getId());
        when(jpaInvoiceRepository.findById(facture.getId())).thenReturn(Optional.of(invoiceJpa));
        when(jpaInvoiceLineRepository.findByInvoice_Id(facture.getId())).thenReturn(java.util.List.of());
        when(jpaInvoicePaymentRepository.findByInvoice_Id(facture.getId())).thenReturn(java.util.List.of());
        when(jpaInvoiceReturnRepository.findByInvoice_Id(facture.getId())).thenReturn(java.util.List.of());
        when(invoiceMapper.toFacture(same(invoiceJpa), anyList(), anyList(), anyList())).thenReturn(facture);
    }

    @BeforeEach
    void setUp() {
        org.mockito.Mockito.lenient().when(processorFactory.getProcessor(TypeFacture.VENTE)).thenReturn(factureProcessor);
        when(companySettingsRepository.findAll()).thenReturn(List.of());
        ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry registry = new ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry();
        ch.sghaier.mystocky.fiscal.tax.TaxApplicationService realTaxService = new ch.sghaier.mystocky.fiscal.tax.TaxApplicationService(registry, companySettingsRepository);
        factureTotalsService = org.mockito.Mockito.spy(new FactureTotalsService(realTaxService));
        invoiceWorkflowSupport = new InvoiceWorkflowSupport(factureDigitalSignatureService);
        invoicePaymentService = new InvoicePaymentService(
                invoiceWriteService,
                processorFactory,
                factureTotalsService,
                factureTaxService,
                notificationService,
                paiementValidationPolicy,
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
                new InvoiceStockAdapter(stockWorkflowFacade, defaultLocationResolver, salesStockLocationResolver, stockLocationRepository),
                invoiceSupplierResolver,
                mock(InvoiceCustomerResolver.class)
        );
        invoiceQueryService = new InvoiceQueryService(invoiceWorkflowSupport, jpaInvoiceRepository, jpaInvoiceLineRepository, jpaInvoicePaymentRepository, jpaInvoiceReturnRepository, paymentLedgerRepository, invoiceMapper, mock(InvoiceFinancialCorrectionPort.class));

        when(messageSource.getMessage(eq("invoice.future_date"), any(), anyString(), any()))
                .thenReturn("Date d'\u00e9mission invalide: une facture future est interdite");
        when(messageSource.getMessage(eq("invoice.not_found"), any(), anyString(), any()))
                .thenReturn("Facture introuvable : ");
        when(messageSource.getMessage(eq("invoice.number_required"), any(), anyString(), any()))
                .thenReturn("Numero de facture requis");
        when(messageSource.getMessage(eq("invoice.type_required"), any(), anyString(), any()))
                .thenReturn("Type de facture requis");

        when(factureRepository.findByNumeroFactureIgnoreCase(anyString())).thenReturn(Optional.empty());
        when(factureRepository.findById(anyString())).thenReturn(Optional.empty());
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(dailySessionService.hasOpenSession(anyString())).thenReturn(true);
        when(dailySessionService.findOpenSessionId(anyString())).thenReturn(Optional.of("default-session"));

        factureService = new FactureService(
                factureRepository,
                factureDigitalSignatureService,
                invoiceCommandService,
                invoiceQueryService
        );
    }

    @Test
    void creerEtTraiterFactureShouldProcessAchatWhenAdminTrustedWithoutOcr() {
        CreateFactureRequest request = buildRequest("FAC-ADMIN-1");
        Facture facture = buildFacture("fact-1", request.getNumeroFacture());

        when(factureNumberingService.resolveNumeroFactureForCreate(request)).thenReturn(request.getNumeroFacture());
        when(factureNumberingService.normalizeAndValidateProvidedNumber(request.getNumeroFacture())).thenReturn(request.getNumeroFacture());
        when(jpaInvoiceRepository.findByNumeroFactureIgnoreCase(request.getNumeroFacture())).thenReturn(Optional.empty());
        when(adapterService.toFacture(request, "admin-user")).thenReturn(facture);
        when(invoiceSupplierResolver.resolveActive(TEST_SUPPLIER_ID)).thenReturn(TEST_SUPPLIER);
        when(processorFactory.getProcessor(TypeFacture.ACHAT)).thenReturn(factureProcessor);

        FactureResponse response = factureService.creerEtTraiterFacture(request, "admin-user", true);

        assertEquals(FactureNature.STOCK, response.getNature());
        verify(stockWorkflowFacade).entry(any());
        verify(factureDigitalSignatureService).refreshSignature(facture, "admin-user", "FACTURE_WORKFLOW");
        verify(invoiceWriteService).writeInvoice(facture);
    }

    @Test
    void creerEtTraiterFactureShouldCreatePendingInvoiceWithoutProcessingWhenRequested() {
        CreateFactureRequest request = buildRequest("FAC-MOB-1");
        request.setTypeFacture(TypeFacture.VENTE);
        request.setFournisseurId(null);
        request.setCreationEnAttente(true);

        Facture facture = buildFacture("fact-mob-1", request.getNumeroFacture());
        facture.setType(TypeFacture.VENTE);
        facture.setStatut(FactureStatus.EN_ATTENTE);

        when(factureNumberingService.resolveNumeroFactureForCreate(request)).thenReturn(request.getNumeroFacture());
        when(factureNumberingService.normalizeAndValidateProvidedNumber(request.getNumeroFacture())).thenReturn(request.getNumeroFacture());
        when(jpaInvoiceRepository.findByNumeroFactureIgnoreCase(request.getNumeroFacture())).thenReturn(Optional.empty());
        when(adapterService.toFacture(request, "agent-user")).thenReturn(facture);

        FactureResponse response = factureService.creerEtTraiterFacture(request, "agent-user", false);

        assertEquals(FactureStatus.EN_ATTENTE, response.getStatut());
        verify(facturePurchaseProductService, never()).resolveAndSyncPurchaseProducts(any(), any());
        verify(processorFactory, never()).getProcessor(any());
        verify(factureProcessor, never()).process(any(), any());
        verify(factureDigitalSignatureService).refreshSignature(facture, "agent-user", "FACTURE_WORKFLOW");
        verify(invoiceWriteService).writeInvoice(facture);
    }

    @Test
    void creerEtTraiterFactureShouldProcessForNonAdminWithoutUpload() {
        CreateFactureRequest request = buildRequest("FAC-AGENT-1");
        Facture facture = buildFacture("fact-2", request.getNumeroFacture());

        when(factureNumberingService.resolveNumeroFactureForCreate(request)).thenReturn(request.getNumeroFacture());
        when(factureNumberingService.normalizeAndValidateProvidedNumber(request.getNumeroFacture())).thenReturn(request.getNumeroFacture());
        when(jpaInvoiceRepository.findByNumeroFactureIgnoreCase(request.getNumeroFacture())).thenReturn(Optional.empty());
        when(adapterService.toFacture(request, "agent-user")).thenReturn(facture);
        when(invoiceSupplierResolver.resolveActive(TEST_SUPPLIER_ID)).thenReturn(TEST_SUPPLIER);
        when(processorFactory.getProcessor(TypeFacture.VENTE)).thenReturn(factureProcessor);

        factureService.creerEtTraiterFacture(request, "agent-user", false);

        verify(stockWorkflowFacade).entry(any());
        verify(factureDigitalSignatureService).refreshSignature(facture, "agent-user", "FACTURE_WORKFLOW");
    }

    @Test
    void creerEtTraiterFactureAchatAvecProduitSansUniteShouldFail() {
        CreateFactureRequest request = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture("FAC-NAT-3")
                .fournisseur("FOURNISSEUR")
                .dateEmission(LocalDate.now())
                .lignes(List.of(
                        LigneFactureRequest.builder()
                                .produitId("prod-1")
                                .nomProduit("Produit stock")
                                .quantite(2d)
                                .prixUnitaire(new BigDecimal("10.000"))
                                .build()
                ))
                .build();

        when(factureNumberingService.resolveNumeroFactureForCreate(request)).thenReturn(request.getNumeroFacture());

        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> factureService.creerEtTraiterFacture(request, "agent-user", false)
        );

        assertEquals("Unite obligatoire pour la ligne 1 d'une facture d'achat liee au stock", ex.getMessage());
        verify(adapterService, never()).toFacture(request, "agent-user");
        verify(processorFactory, never()).getProcessor(any());
        verify(stockService, never()).applyStockDeltaBatch(anyList(), any());
    }

    @Test
    void updateFactureShouldProcessAchatWhenAdminTrustedWithoutOcr() {
        CreateFactureRequest request = buildRequest("FAC-UPD-1");
        Facture facture = buildFacture("fact-upd-1", request.getNumeroFacture());

        mockJpaLoadFacture(facture);
        when(factureRepository.findById(facture.getId())).thenReturn(Optional.of(facture));
        when(factureNumberingService.resolveNumeroFactureForUpdate(request, facture)).thenReturn(request.getNumeroFacture());
        when(factureNumberingService.normalizeAndValidateProvidedNumber(request.getNumeroFacture())).thenReturn(request.getNumeroFacture());
        when(invoiceSupplierResolver.resolveActive(TEST_SUPPLIER_ID)).thenReturn(TEST_SUPPLIER);
        ch.sghaier.mystocky.domain.entity.InvoiceJpa existingJpa = mock(ch.sghaier.mystocky.domain.entity.InvoiceJpa.class);
        when(existingJpa.getId()).thenReturn("fact-upd-1");
        when(jpaInvoiceRepository.findByNumeroFactureIgnoreCase(request.getNumeroFacture())).thenReturn(Optional.of(existingJpa));

        FactureResponse response = factureService.updateFacture("fact-upd-1", request, "admin-user", true);

        assertNotNull(response);
        verify(stockService, never()).applyStockDeltaBatch(anyList(), eq("admin-user"));
        verify(factureDigitalSignatureService).refreshSignature(facture, "admin-user", "FACTURE_WORKFLOW");
        verify(invoiceWriteService).writeInvoice(facture);
    }

    @Test
    void creerEtTraiterFactureShouldNormalizeInvoiceNumberAndSupplier() {
        CreateFactureRequest request = buildRequest(" fac-abc_01 ");
        request.setFournisseurId(TEST_SUPPLIER_ID);

        Facture facture = buildFacture("fact-norm-1", "FAC-ABC_01");

        when(factureNumberingService.resolveNumeroFactureForCreate(request)).thenReturn("FAC-ABC_01");
        when(factureNumberingService.normalizeAndValidateProvidedNumber("FAC-ABC_01")).thenReturn("FAC-ABC_01");
        when(factureRepository.findByNumeroFactureIgnoreCase("FAC-ABC_01")).thenReturn(Optional.empty());
        when(adapterService.toFacture(request, "agent-user")).thenReturn(facture);
        when(invoiceSupplierResolver.resolveActive(TEST_SUPPLIER_ID)).thenReturn(TEST_SUPPLIER);
        when(processorFactory.getProcessor(TypeFacture.ACHAT)).thenReturn(factureProcessor);

        factureService.creerEtTraiterFacture(request, "agent-user", false);

        assertEquals("FAC-ABC_01", request.getNumeroFacture());
        verify(invoiceSupplierResolver).resolveActive(TEST_SUPPLIER_ID);
        verify(factureRepository).findByNumeroFactureIgnoreCase("FAC-ABC_01");
    }

    @Test
    void creerEtTraiterFactureWithFutureDateShouldFail() {
        CreateFactureRequest request = buildRequest("FAC-FUT-1");
        request.setDateEmission(LocalDate.now().plusDays(1));

        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> factureService.creerEtTraiterFacture(request, "agent-user", false)
        );

        assertEquals("Date d'\u00e9mission invalide: une facture future est interdite", ex.getMessage());
        verify(adapterService, never()).toFacture(any(), any());
        verify(factureNumberingService, never()).resolveNumeroFactureForCreate(any());
    }

    @Test
    void creerEtTraiterFactureWithIncompleteSellerIdentityShouldFail() {
        CreateFactureRequest request = buildRequest("FAC-ID-1");
        request.setVendeur(ch.sghaier.mystocky.dto.facture.FacturePartyRequest.builder()
                .adresse("Tunis")
                .matriculeFiscal("1234567A")
                .build());

        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> factureService.creerEtTraiterFacture(request, "agent-user", false)
        );

        assertEquals("Nom vendeur obligatoire si identite fiscale renseignee", ex.getMessage());
        verify(factureNumberingService, never()).resolveNumeroFactureForCreate(any());
    }

    @Test
    void countSalesInvoicesByProductIdsShouldCountDistinctSalesAcrossRepository() {
        Facture sale1 = buildVenteFacture("sale-1", "VENTE-1", 3d, new BigDecimal("10.00"), FactureStatus.VALIDEE);
        sale1.getLignes().get(0).setProduitId("prod-1");

        Facture sale2 = buildVenteFacture("sale-2", "VENTE-2", 5d, new BigDecimal("12.00"), FactureStatus.PAYEE);
        sale2.getLignes().get(0).setProduitId("prod-1");
        sale2.getLignes().add(LigneFacture.builder()
                .produitId("prod-1")
                .nomProduit("Produit test")
                .quantite(1d)
                .unite("piece")
                .prixUnitaire(new BigDecimal("12.00"))
                .build());

        Facture sale3 = buildVenteFacture("sale-3", "VENTE-3", 2d, new BigDecimal("9.00"), FactureStatus.VALIDEE);
        sale3.getLignes().get(0).setProduitId("prod-2");

        Facture cancelled = buildVenteFacture("sale-4", "VENTE-4", 2d, new BigDecimal("9.00"), FactureStatus.ANNULEE);
        cancelled.getLignes().get(0).setProduitId("prod-1");

        Map<String, Facture> invoiceMap = new java.util.LinkedHashMap<>();
        invoiceMap.put("sale-1", sale1);
        invoiceMap.put("sale-2", sale2);
        invoiceMap.put("sale-3", sale3);
        invoiceMap.put("sale-4", cancelled);
        java.util.Map<String, List<ch.sghaier.mystocky.domain.entity.InvoiceLineJpa>> lineMap = new java.util.HashMap<>();
        List<ch.sghaier.mystocky.domain.entity.InvoiceJpa> jpaInvoices = new java.util.ArrayList<>();
        for (var entry : invoiceMap.entrySet()) {
            ch.sghaier.mystocky.domain.entity.InvoiceJpa jpa = invoiceMapper.toInvoiceJpa(entry.getValue());
            jpaInvoices.add(jpa);
            lineMap.put(entry.getKey(), invoiceMapper.toLineJpas(jpa, entry.getValue().getLignes()));
        }
        when(jpaInvoiceRepository.findByProductIdsInLines(any(), any())).thenReturn(jpaInvoices);
        for (var entry : lineMap.entrySet()) {
            when(jpaInvoiceLineRepository.findByInvoice_Id(eq(entry.getKey()))).thenReturn(entry.getValue());
        }
        when(jpaInvoicePaymentRepository.findByInvoice_Id(any())).thenReturn(List.of());
        when(jpaInvoiceReturnRepository.findByInvoice_Id(any())).thenReturn(List.of());
        when(invoiceMapper.toFacture(any(), anyList(), anyList(), anyList()))
                .thenAnswer(inv -> invoiceMap.get(((ch.sghaier.mystocky.domain.entity.InvoiceJpa) inv.getArgument(0)).getId()));

        var counts = factureService.countSalesInvoicesByProductIds(List.of("prod-1", "prod-2"), "sale-1");

        assertEquals(1L, counts.get("prod-1"));
        assertEquals(1L, counts.get("prod-2"));
    }

    @Test
    void listSalesInvoicesByProductShouldReturnSortedLinkedSales() {
        Facture sale1 = buildVenteFacture("sale-1", "VENTE-1", 3d, new BigDecimal("10.00"), FactureStatus.VALIDEE);
        sale1.getLignes().get(0).setProduitId("prod-1");
        sale1.setDateCreation(LocalDateTime.now().minusDays(2));

        Facture sale2 = buildVenteFacture("sale-2", "VENTE-2", 5d, new BigDecimal("12.00"), FactureStatus.PAYEE);
        sale2.getLignes().get(0).setProduitId("prod-1");
        sale2.setDateCreation(LocalDateTime.now().minusHours(3));

        Facture otherProduct = buildVenteFacture("sale-3", "VENTE-3", 2d, new BigDecimal("9.00"), FactureStatus.VALIDEE);
        otherProduct.getLignes().get(0).setProduitId("prod-2");

        Map<String, Facture> invoiceMap2 = new java.util.LinkedHashMap<>();
        invoiceMap2.put("sale-1", sale1);
        invoiceMap2.put("sale-2", sale2);
        invoiceMap2.put("sale-3", otherProduct);
        java.util.Map<String, List<ch.sghaier.mystocky.domain.entity.InvoiceLineJpa>> lineMap2 = new java.util.HashMap<>();
        List<ch.sghaier.mystocky.domain.entity.InvoiceJpa> jpaInvoices2 = new java.util.ArrayList<>();
        for (var entry : invoiceMap2.entrySet()) {
            ch.sghaier.mystocky.domain.entity.InvoiceJpa jpa = invoiceMapper.toInvoiceJpa(entry.getValue());
            jpaInvoices2.add(jpa);
            lineMap2.put(entry.getKey(), invoiceMapper.toLineJpas(jpa, entry.getValue().getLignes()));
        }
        when(jpaInvoiceRepository.findByProductInLines(any(), any(), any())).thenReturn(jpaInvoices2);
        for (var entry : lineMap2.entrySet()) {
            when(jpaInvoiceLineRepository.findByInvoice_Id(eq(entry.getKey()))).thenReturn(entry.getValue());
        }
        when(jpaInvoicePaymentRepository.findByInvoice_Id(any())).thenReturn(List.of());
        when(jpaInvoiceReturnRepository.findByInvoice_Id(any())).thenReturn(List.of());
        when(invoiceMapper.toFacture(any(), anyList(), anyList(), anyList()))
                .thenAnswer(inv -> invoiceMap2.get(((ch.sghaier.mystocky.domain.entity.InvoiceJpa) inv.getArgument(0)).getId()));

        var linkedSales = factureService.listSalesInvoicesByProduct("prod-1", "sale-1");

        assertEquals(1, linkedSales.size());
        assertEquals("sale-2", linkedSales.get(0).getId());
        assertEquals("VENTE-2", linkedSales.get(0).getNumeroFacture());
    }

    @Test
    void listLinkedPurchaseInvoicesShouldReturnSortedPurchases() {
        Facture purchase1 = buildFacture("purchase-1", "ACHAT-1");
        purchase1.setDateCreation(LocalDateTime.now().minusDays(2));
        purchase1.getLignes().get(0).setProduitId("prod-1");

        Facture purchase2 = buildFacture("purchase-2", "ACHAT-2");
        purchase2.setDateCreation(LocalDateTime.now().minusHours(3));
        purchase2.getLignes().get(0).setProduitId("prod-1");

        Facture otherPurchase = buildFacture("purchase-3", "ACHAT-3");
        otherPurchase.getLignes().get(0).setProduitId("prod-2");

        Map<String, Facture> invoiceMap3 = new java.util.LinkedHashMap<>();
        invoiceMap3.put("purchase-1", purchase1);
        invoiceMap3.put("purchase-2", purchase2);
        invoiceMap3.put("purchase-3", otherPurchase);
        java.util.Map<String, List<ch.sghaier.mystocky.domain.entity.InvoiceLineJpa>> lineMap3 = new java.util.HashMap<>();
        List<ch.sghaier.mystocky.domain.entity.InvoiceJpa> jpaInvoices3 = new java.util.ArrayList<>();
        for (var entry : invoiceMap3.entrySet()) {
            ch.sghaier.mystocky.domain.entity.InvoiceJpa jpa = invoiceMapper.toInvoiceJpa(entry.getValue());
            jpaInvoices3.add(jpa);
            lineMap3.put(entry.getKey(), invoiceMapper.toLineJpas(jpa, entry.getValue().getLignes()));
        }
        when(jpaInvoiceRepository.findByProductInLinesOrName(any(), any(), any(), any())).thenReturn(jpaInvoices3);
        for (var entry : lineMap3.entrySet()) {
            when(jpaInvoiceLineRepository.findByInvoice_Id(eq(entry.getKey()))).thenReturn(entry.getValue());
        }
        when(jpaInvoicePaymentRepository.findByInvoice_Id(any())).thenReturn(List.of());
        when(jpaInvoiceReturnRepository.findByInvoice_Id(any())).thenReturn(List.of());

        var linkedPurchases = factureService.listLinkedPurchaseInvoices("prod-1", "Produit test", "purchase-1");

        verify(jpaInvoiceRepository).findByProductInLinesOrName(eq("prod-1"), eq("Produit test"), eq(TypeFacture.ACHAT.name()), any());
        verify(jpaInvoiceLineRepository, atLeastOnce()).findByInvoice_Id(anyString());

        assertEquals(1, linkedPurchases.size());
        assertEquals("purchase-2", linkedPurchases.get(0).getId());
        assertEquals("ACHAT-2", linkedPurchases.get(0).getNumeroFacture());
    }

    @Test
    void enregistrerRetourShouldApplyCommandFlowAndGenerateAvoir() {
        Facture facture = buildVenteFacture("fact-ret-1", "FAC-RET-1", 10d, new BigDecimal("5.00"), FactureStatus.PAYEE);
        facture.setMontantPaye(new BigDecimal("100.00"));

        RetourFactureRequest request = RetourFactureRequest.builder()
                .produitId("prod-1")
                .unite("piece")
                .quantite(2d)
                .localisation("MAGASIN")
                .motif("Retour client")
                .build();

        mockJpaLoadFacture(facture);

        FactureResponse response = factureService.enregistrerRetour("fact-ret-1", request, "agent-user");

        assertEquals(10d, facture.getLignes().get(0).getQuantite());
        assertEquals(1, facture.getHistoriqueRetours().size());
        RetourFacture retour = facture.getHistoriqueRetours().get(0);
        assertTrue(Boolean.TRUE.equals(retour.getActif()));
        assertNotNull(retour.getAvoirNumero());
        assertNotNull(retour.getMontantAvoir());
        assertTrue(retour.getMontantAvoir().compareTo(BigDecimal.ZERO) > 0);
        assertTrue(Boolean.TRUE.equals(retour.getTvaApplicable()));
        assertEquals(0, retour.getTauxTva().compareTo(new BigDecimal("0.19")));
        assertEquals("MAGASIN", retour.getLocalisation());
        assertEquals(FactureStatus.PAYEE, facture.getStatut());
        assertEquals(1, response.getHistoriqueRetours().size());

        assertFalse(Boolean.TRUE.equals(retour.getStockMovementApplied()));
        verify(stockWorkflowFacade, never()).entry(any(StockEntryRequest.class));

        verify(notificationService, times(2)).createFactureReturnedAlert(eq("agent-user"), eq("FAC-RET-1"), any());
        verify(notificationService, never()).createFactureCancelledAlert(any(), any(), any());
        verify(invoiceWriteService).writeInvoice(facture);
    }

    @Test
    void enregistrerRetourShouldFailWhenMultipleMatchingLinesAndNoIndex() {
        Facture facture = buildVenteFactureWithDuplicateLines("fact-ret-dup", "FAC-RET-DUP", FactureStatus.VALIDEE);

        RetourFactureRequest request = RetourFactureRequest.builder()
                .produitId("prod-1")
                .unite("piece")
                .quantite(1d)
                .build();

        mockJpaLoadFacture(facture);

        ConflictException ex = assertThrows(
                ConflictException.class,
                () -> factureService.enregistrerRetour("fact-ret-dup", request, "agent-user")
        );

        assertTrue(ex.getMessage().contains("Plusieurs lignes correspondent"));
        verifyNoInteractions(stockWorkflowFacade);
        verify(invoiceWriteService, never()).writeInvoice(any());
    }

    @Test
    void enregistrerRetourShouldUseLigneIndexWhenProvided() {
        Facture facture = buildVenteFactureWithDuplicateLines("fact-ret-index", "FAC-RET-IDX", FactureStatus.VALIDEE);

        RetourFactureRequest request = RetourFactureRequest.builder()
                .produitId("prod-1")
                .unite("piece")
                .quantite(1d)
                .ligneIndex(1)
                .localisation("ENTREPOT_B")
                .motif("Retour lot B")
                .build();

        mockJpaLoadFacture(facture);

        factureService.enregistrerRetour("fact-ret-index", request, "agent-user");

        assertEquals(6d, facture.getLignes().get(0).getQuantite());
        assertEquals(4d, facture.getLignes().get(1).getQuantite());
        assertEquals(FactureStatus.VALIDEE, facture.getStatut());

        RetourFacture retour = facture.getHistoriqueRetours().get(0);
        assertEquals("Lot B", retour.getNomProduit());
        assertEquals("ENTREPOT_B", retour.getLocalisation());
        assertNull(retour.getAvoirNumero());
        assertEquals(0, retour.getMontantAvoir().compareTo(BigDecimal.ZERO));
        assertEquals(1, retour.getLigneIndex());

        verify(stockWorkflowFacade, never()).entry(any(StockEntryRequest.class));
        verify(notificationService, times(1)).createFactureReturnedAlert(eq("agent-user"), eq("FAC-RET-IDX"), any());
    }

    @Test
    void enregistrerRetourShouldTrackDuplicateLinesIndependentlyAndPersistResolvedIndex() {
        Facture facture = buildVenteFactureWithDuplicateLines("fact-ret-lines", "FAC-RET-LINES", FactureStatus.VALIDEE);
        mockJpaLoadFacture(facture);

        FactureResponse firstResponse = factureService.enregistrerRetour(
                facture.getId(), duplicateLineReturnRequest(5d, 0), "agent-user");
        FactureResponse secondResponse = factureService.enregistrerRetour(
                facture.getId(), duplicateLineReturnRequest(4d, 1), "agent-user");

        assertEquals(0, facture.getHistoriqueRetours().get(0).getLigneIndex());
        assertEquals(1, facture.getHistoriqueRetours().get(1).getLigneIndex());
        assertEquals(0, firstResponse.getHistoriqueRetours().get(0).getLigneIndex());
        assertEquals(1, secondResponse.getHistoriqueRetours().get(1).getLigneIndex());

        ch.sghaier.mystocky.mappers.InvoiceMapper mapper = new ch.sghaier.mystocky.mappers.InvoiceMapper();
        List<ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa> persisted =
                mapper.toReturnJpas(null, facture.getHistoriqueRetours());
        assertEquals(1, persisted.get(1).getLineIndex());
        List<RetourFacture> reloaded = mapper.toRetourFactures(persisted);
        assertEquals(0, reloaded.get(0).getLigneIndex());
        assertEquals(1, reloaded.get(1).getLigneIndex());
        verify(stockWorkflowFacade, never()).entry(any(StockEntryRequest.class));
    }

    @Test
    void enregistrerRetourShouldEnforceCumulativeLimitPerDuplicateLine() {
        Facture facture = buildVenteFactureWithDuplicateLines("fact-ret-same-line", "FAC-RET-SAME", FactureStatus.VALIDEE);
        mockJpaLoadFacture(facture);

        factureService.enregistrerRetour(facture.getId(), duplicateLineReturnRequest(3d, 1), "agent-user");
        factureService.enregistrerRetour(facture.getId(), duplicateLineReturnRequest(1d, 1), "agent-user");

        ConflictException ex = assertThrows(
                ConflictException.class,
                () -> factureService.enregistrerRetour(facture.getId(), duplicateLineReturnRequest(0.1d, 1), "agent-user")
        );

        assertTrue(ex.getMessage().contains("ligne 1"));
        assertEquals(2, facture.getHistoriqueRetours().size());
        verify(stockWorkflowFacade, never()).entry(any(StockEntryRequest.class));
    }

    @Test
    void enregistrerRetourShouldAllocateLegacyHistoryByInvoiceLineOrderAndIgnoreInactiveReturns() {
        Facture facture = buildVenteFactureWithDuplicateLines("fact-ret-legacy", "FAC-RET-LEGACY", FactureStatus.VALIDEE);
        facture.setHistoriqueRetours(new ArrayList<>(List.of(
                RetourFacture.builder().id("legacy-a").produitId("prod-1").unite("piece")
                        .prixUnitaire(new BigDecimal("3.00")).quantite(4d).actif(true).build(),
                RetourFacture.builder().id("legacy-b").produitId("prod-1").unite("piece")
                        .prixUnitaire(new BigDecimal("3.00")).quantite(3d).actif(true).build(),
                RetourFacture.builder().id("inactive").produitId("prod-1").unite("piece")
                        .prixUnitaire(new BigDecimal("3.00")).quantite(100d).actif(false).build()
        )));
        mockJpaLoadFacture(facture);

        factureService.enregistrerRetour(facture.getId(), duplicateLineReturnRequest(3d, 1), "agent-user");

        assertEquals(1, facture.getHistoriqueRetours().get(3).getLigneIndex());
        assertThrows(
                ConflictException.class,
                () -> factureService.enregistrerRetour(facture.getId(), duplicateLineReturnRequest(0.1d, 1), "agent-user")
        );
        verify(stockWorkflowFacade, never()).entry(any(StockEntryRequest.class));
    }

    @Test
    void enregistrerRetourShouldRejectLegacyHistoryExceedingMatchingLineCapacity() {
        Facture facture = buildVenteFactureWithDuplicateLines("fact-ret-overflow", "FAC-RET-OVERFLOW", FactureStatus.VALIDEE);
        facture.setHistoriqueRetours(new ArrayList<>(List.of(
                RetourFacture.builder().id("legacy-overflow").produitId("prod-1").unite("piece")
                        .prixUnitaire(new BigDecimal("3.00")).quantite(11d).actif(true).build()
        )));
        mockJpaLoadFacture(facture);

        ConflictException ex = assertThrows(
                ConflictException.class,
                () -> factureService.enregistrerRetour(facture.getId(), duplicateLineReturnRequest(1d, 1), "agent-user")
        );

        assertTrue(ex.getMessage().contains("Historique de retours incoherent"));
        verifyNoInteractions(stockWorkflowFacade);
        verify(invoiceWriteService, never()).writeInvoice(any());
    }

    @Test
    void enregistrerRetourShouldFailWhenNoReturnLocationCanBeResolved() {
        Facture facture = buildVenteFacture("fact-ret-location", "FAC-RET-LOC", 5d, new BigDecimal("4.00"), FactureStatus.VALIDEE);
        facture.getLignes().get(0).setLocalisation(null);

        RetourFactureRequest request = RetourFactureRequest.builder()
                .produitId("prod-1")
                .unite("piece")
                .quantite(1d)
                .build();

        mockJpaLoadFacture(facture);

        ConflictException ex = assertThrows(
                ConflictException.class,
                () -> factureService.enregistrerRetour("fact-ret-location", request, "agent-user")
        );

        assertTrue(ex.getMessage().contains("Emplacement retour obligatoire"));
        verifyNoInteractions(stockWorkflowFacade);
        verify(invoiceWriteService, never()).writeInvoice(any());
    }

    @Test
    void enregistrerRetourShouldRejectQuantityAboveLineWithoutStockMutation() {
        Facture facture = buildVenteFacture("fact-ret-over", "FAC-RET-OVER", 2d, new BigDecimal("4.00"), FactureStatus.VALIDEE);

        RetourFactureRequest request = RetourFactureRequest.builder()
                .produitId("prod-1")
                .unite("piece")
                .quantite(3d)
                .localisation("ENTREPOT_A")
                .build();

        mockJpaLoadFacture(facture);

        ConflictException ex = assertThrows(
                ConflictException.class,
                () -> factureService.enregistrerRetour("fact-ret-over", request, "agent-user")
        );

        assertTrue(ex.getMessage().contains("maximum autorise 2.0 piece"));
        verifyNoInteractions(stockWorkflowFacade);
        verify(invoiceWriteService, never()).writeInvoice(any());
    }

    @Test
    void annulerRetourShouldRollbackStockAndRestoreLine() {
        Facture facture = buildVenteFacture("fact-ret-cancel", "FAC-RET-CANCEL", 8d, new BigDecimal("5.00"), FactureStatus.PAYEE);
        facture.setMontantPaye(new BigDecimal("100.00"));
        facture.setHistoriqueRetours(new ArrayList<>(List.of(
                RetourFacture.builder()
                        .id("ret-1")
                        .produitId("prod-1")
                        .nomProduit("Produit Vente")
                        .unite("piece")
                        .quantite(2d)
                        .localisation("ENTREPOT_A")
                        .prixUnitaire(new BigDecimal("5.00"))
                        .montantHtRetour(new BigDecimal("10.00"))
                        .montantTvaRetour(new BigDecimal("1.90"))
                        .montantTtcRetour(new BigDecimal("11.90"))
                        .montantAvoir(new BigDecimal("4.00"))
                        .avoirNumero("AV-FAC-RET-CANCEL-1")
                        .actif(true)
                        .build()
        )));

        mockJpaLoadFacture(facture);

        ch.sghaier.mystocky.domain.entity.StockLocationJpa entrepotA = mock(ch.sghaier.mystocky.domain.entity.StockLocationJpa.class);
        when(entrepotA.getCode()).thenReturn("ENTREPOT_A");
        when(entrepotA.getKind()).thenReturn(ch.sghaier.mystocky.domain.location.LocationKind.STORAGE_AREA);
        when(salesStockLocationResolver.resolveToStorageArea("ENTREPOT_A")).thenReturn("ENTREPOT_A");
        when(stockLocationRepository.findByCode("ENTREPOT_A")).thenReturn(Optional.of(entrepotA));

        factureService.annulerRetour("fact-ret-cancel", "ret-1", "Correction", "agent-user");

        assertEquals(8d, facture.getLignes().get(0).getQuantite());
        assertTrue(Boolean.TRUE.equals(facture.getLignes().get(0).getTvaApplicable()));
        assertEquals(0, facture.getLignes().get(0).getTauxTva().compareTo(new BigDecimal("0.19")));
        RetourFacture retour = facture.getHistoriqueRetours().get(0);
        assertFalse(Boolean.TRUE.equals(retour.getActif()));
        assertEquals("agent-user", retour.getAnnuleParUserId());
        assertEquals("Correction", retour.getMotifAnnulation());
        assertNull(retour.getAvoirNumero());
        assertEquals(0, retour.getMontantAvoir().compareTo(BigDecimal.ZERO));

        // VENTE return cancellation -> stock goes OUT -> exit is called
        ArgumentCaptor<StockExitRequest> exitCaptor = ArgumentCaptor.forClass(StockExitRequest.class);
        verify(stockWorkflowFacade).exit(exitCaptor.capture());
        StockExitRequest exitReq = exitCaptor.getValue();
        assertEquals("ENTREPOT_A", exitReq.locationCode());
        assertEquals(2.0, exitReq.quantity());

        verify(notificationService).createFactureReturnedAlert(eq("agent-user"), eq("FAC-RET-CANCEL"), any());
        verify(notificationService, never()).createFactureCancelledAlert(any(), any(), any());
        verify(invoiceWriteService).writeInvoice(facture);
    }

    @Test
    void annulerRetourShouldFailWhenRetourAlreadyCancelled() {
        Facture facture = buildVenteFacture("fact-ret-inactive", "FAC-RET-INACTIVE", 8d, new BigDecimal("5.00"), FactureStatus.VALIDEE);
        facture.setHistoriqueRetours(new ArrayList<>(List.of(
                RetourFacture.builder()
                        .id("ret-2")
                        .produitId("prod-1")
                        .unite("piece")
                        .quantite(2d)
                        .actif(false)
                        .build()
        )));

        mockJpaLoadFacture(facture);

        ConflictException ex = assertThrows(
                ConflictException.class,
                () -> factureService.annulerRetour("fact-ret-inactive", "ret-2", "Motif", "agent-user")
        );

        assertTrue(ex.getMessage().contains("Retour deja annule"));
        verifyNoInteractions(stockWorkflowFacade);
        verify(invoiceWriteService, never()).writeInvoice(any());
    }

    private CreateFactureRequest buildRequest(String numeroFacture) {
        return CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture(numeroFacture)
                .fournisseurId("00000000-0000-0000-0000-000000000001")
                .dateEmission(LocalDate.now())
                .lignes(List.of(
                        LigneFactureRequest.builder()
                                .produitId("prod-1")
                                .nomProduit("Produit Test")
                                .quantite(2d)
                                .unite("u")
                                .prixUnitaire(new BigDecimal("10.00"))
                                .build()
                ))
                .build();
    }

    private Facture buildFacture(String id, String numeroFacture) {
        LigneFacture ligne = LigneFacture.builder()
                .produitId("prod-1")
                .nomProduit("Produit Test")
                .quantite(2d)
                .unite("u")
                .prixUnitaire(new BigDecimal("10.00"))
                .sousTotal(new BigDecimal("20.00"))
                .build();

        return Facture.builder()
                .id(id)
                .type(TypeFacture.ACHAT)
                .numeroFacture(numeroFacture)
                .fournisseur("Fournisseur Test")
                .dateEmission(LocalDate.now())
                .statut(FactureStatus.EN_ATTENTE)
                .lignes(List.of(ligne))
                .build();
    }

    private Facture buildVenteFacture(
            String id,
            String numeroFacture,
            double quantite,
            BigDecimal prixUnitaire,
            FactureStatus statut
    ) {
        LigneFacture ligne = LigneFacture.builder()
                .produitId("prod-1")
                .nomProduit("Produit Vente")
                .quantite(quantite)
                .unite("piece")
                .localisation("ENTREPOT_A")
                .prixUnitaire(prixUnitaire)
                .sousTotal(prixUnitaire.multiply(BigDecimal.valueOf(quantite)))
                .tvaApplicable(true)
                .tauxTva(new BigDecimal("0.19"))
                .build();

        Facture facture = Facture.builder()
                .id(id)
                .type(TypeFacture.VENTE)
                .numeroFacture(numeroFacture)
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

    private Facture buildVenteFactureWithDuplicateLines(String id, String numeroFacture, FactureStatus statut) {
        LigneFacture lineA = LigneFacture.builder()
                .produitId("prod-1")
                .nomProduit("Lot A")
                .quantite(6d)
                .unite("piece")
                .localisation("ENTREPOT_A")
                .prixUnitaire(new BigDecimal("3.00"))
                .sousTotal(new BigDecimal("18.00"))
                .build();

        LigneFacture lineB = LigneFacture.builder()
                .produitId("prod-1")
                .nomProduit("Lot B")
                .quantite(4d)
                .unite("piece")
                .localisation("ENTREPOT_B")
                .prixUnitaire(new BigDecimal("3.00"))
                .sousTotal(new BigDecimal("12.00"))
                .build();

        Facture facture = Facture.builder()
                .id(id)
                .type(TypeFacture.VENTE)
                .numeroFacture(numeroFacture)
                .fournisseur("Client Test")
                .dateEmission(LocalDate.now())
                .statut(statut)
                .lignes(new ArrayList<>(List.of(lineA, lineB)))
                .historiqueRetours(new ArrayList<>())
                .montantPaye(BigDecimal.ZERO)
                .build();
        facture.recalculerMontants(new BigDecimal("0.19"));
        facture.setStatut(statut);
        return facture;
    }

    private RetourFactureRequest duplicateLineReturnRequest(double quantity, int lineIndex) {
        return RetourFactureRequest.builder()
                .produitId("prod-1")
                .unite("piece")
                .quantite(quantity)
                .ligneIndex(lineIndex)
                .build();
    }
}
