package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockAdapter;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.UiConfigService;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.services.facture.FactureAdapterService;
import ch.sghaier.mystocky.services.facture.FactureNumberingService;
import ch.sghaier.mystocky.services.facture.FactureTotalsService;
import ch.sghaier.mystocky.services.facture.FactureTaxService;
import ch.sghaier.mystocky.services.facture.FactureProcessorFactory;
import ch.sghaier.mystocky.services.facture.InvoiceCommandService;
import ch.sghaier.mystocky.services.facture.InvoiceReturnService;
import ch.sghaier.mystocky.services.facture.InvoiceCustomerResolver;
import ch.sghaier.mystocky.services.facture.InvoicePaymentService;
import ch.sghaier.mystocky.sales.application.invoice.PurchaseInvoiceReturnService;
import ch.sghaier.mystocky.returns.internal.InvoiceReturnStockLinkService;
import ch.sghaier.mystocky.services.facture.InvoiceWorkflowSupport;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.facture.InvoiceWriteService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.NotificationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.math.BigDecimal;
import java.util.ArrayList;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@SpringBootTest(classes = FactureStockRollbackIntegrationTest.TestApplication.class, webEnvironment = WebEnvironment.NONE)
class FactureStockRollbackIntegrationTest {

    @SpringBootConfiguration
    @EnableAutoConfiguration
    @ComponentScan(
            basePackageClasses = {InvoiceCommandService.class, InvoiceMapper.class, InvoiceStockAdapter.class},
            useDefaultFilters = false,
            includeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = {
                    InvoiceCommandService.class,
                    InvoiceWriteService.class,
                    InvoiceReturnService.class,
                    InvoiceMapper.class,
                    InvoiceStockAdapter.class,
                    InvoiceSupplierResolver.class
            })
    )
    @EnableJpaRepositories(
            basePackageClasses = {
                    JpaInvoiceRepository.class,
                    JpaInvoiceLineRepository.class,
                    JpaInvoicePaymentRepository.class,
                    JpaInvoiceReturnRepository.class
            },
            excludeFilters = @ComponentScan.Filter(type = FilterType.REGEX, pattern = "ch\\.sghaier\\.mystocky\\.domain\\.jparepo\\.(?!JpaInvoice).*")
    )
    @EntityScan("ch.sghaier.mystocky.domain.entity")
    static class TestApplication {
    }

    @Autowired
    private InvoiceCommandService invoiceCommandService;

    @Autowired
    private JpaInvoiceRepository jpaInvoiceRepository;

    @Autowired
    private JpaInvoiceLineRepository jpaInvoiceLineRepository;

    @Autowired
    private JpaInvoiceReturnRepository jpaInvoiceReturnRepository;

    @Autowired
    private InvoiceWriteService invoiceWriteService;

    @Autowired
    private InvoiceReturnService actualInvoiceReturnService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private StockWorkflowFacade stockWorkflowFacade;

    @MockBean
    private FactureRepository factureRepository;

    @MockBean
    private FactureProcessorFactory factureProcessorFactory;

    @MockBean
    private FactureAdapterService factureAdapterService;

    @MockBean
    private FactureTotalsService factureTotalsService;

    @MockBean
    private FactureTaxService factureTaxService;

    @MockBean
    private FactureNumberingService factureNumberingService;

    @MockBean
    private InvoiceWorkflowSupport invoiceWorkflowSupport;

    @MockBean
    private InvoicePaymentService invoicePaymentService;

    @MockBean
    private PurchaseInvoiceReturnService purchaseInvoiceReturnService;

    @MockBean
    private InvoiceReturnStockLinkService invoiceReturnStockLinkService;

    @MockBean
    private InvoiceCustomerResolver invoiceCustomerResolver;

    @MockBean
    private NotificationService notificationService;

    @MockBean
    private AgentDailySessionService dailySessionService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private CompanyConfigService companyConfigService;

    @MockBean
    private UiConfigService uiConfigService;

    @MockBean
    private DefaultLocationResolver defaultLocationResolver;

    @MockBean
    private ch.sghaier.mystocky.services.stock.SalesStockLocationResolver salesStockLocationResolver;

    @MockBean
    private ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository stockLocationRepository;

    @MockBean
    private InvoiceSupplierResolver invoiceSupplierResolver;

    @Test
    void invoice_creation_should_rollback_when_stock_fails() {
        when(stockWorkflowFacade.entry(any())).thenThrow(new RuntimeException("Simulated stock failure"));
        when(stockWorkflowFacade.entryBatch(any())).thenThrow(new RuntimeException("Simulated stock failure"));
        when(stockWorkflowFacade.exit(any())).thenThrow(new RuntimeException("Simulated stock failure"));
        when(stockWorkflowFacade.exitBatch(any())).thenThrow(new RuntimeException("Simulated stock failure"));
        when(factureRepository.findByNumeroFactureIgnoreCase(any())).thenReturn(Optional.empty());
        when(factureNumberingService.resolveNumeroFactureForCreate(any())).thenReturn("ROLLBACK-1");
        when(invoiceWorkflowSupport.trimToNull(any())).thenAnswer(invocation -> {
            String value = invocation.getArgument(0);
            if (value == null) return null;
            String trimmed = value.trim();
            return trimmed.isEmpty() ? null : trimmed;
        });
        when(invoiceWorkflowSupport.hasText(any())).thenAnswer(invocation -> {
            String value = invocation.getArgument(0);
            return value != null && !value.trim().isEmpty();
        });

        LigneFacture line = new LigneFacture();
        line.setProduitId("prod-rollback");
        line.setQuantite(1d);
        line.setUnite("pcs");
        line.setLocalisation("LOC-R");

        Facture facture = new Facture();
        facture.setType(TypeFacture.VENTE);
        facture.setStatut(FactureStatus.EN_ATTENTE);
        facture.setNumeroFacture("ROLLBACK-1");
        facture.setLignes(List.of(line));

        when(factureAdapterService.toFacture(any(CreateFactureRequest.class), any())).thenReturn(facture);

        CreateFactureRequest req = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture("ROLLBACK-1")
                .dateEmission(LocalDate.now())
                .lignes(List.of(LigneFactureRequest.builder()
                        .produitId("prod-rollback")
                        .quantite(1d)
                        .unite("pcs")
                        .localisation("LOC-R")
                        .prixUnitaire(null)
                        .build()))
                .build();

        Assertions.assertThrows(Exception.class, () -> invoiceCommandService.create(req, "test-user"));

        Optional<?> found = jpaInvoiceRepository.findByNumeroFactureIgnoreCase("ROLLBACK-1");
        Assertions.assertTrue(found.isEmpty(), "InvoiceJpa should not be persisted when stock update fails");
    }

    @Test
    void invoiceReturnRollsBackStockAndReturnSnapshotWhenLaterSessionWriteFails() {
        String invoiceId = "INVOICE-RETURN-TX-ROLLBACK";
        jdbcTemplate.execute("create table if not exists transaction_probe (id varchar(100) primary key)");
        jdbcTemplate.update("delete from transaction_probe");

        LigneFacture line = LigneFacture.builder()
                .produitId("product-return-tx")
                .nomProduit("Rollback product")
                .quantite(2d)
                .unite("PIECE")
                .localisation("STORE-RETURN-TX")
                .prixUnitaire(new BigDecimal("10.000"))
                .sousTotal(new BigDecimal("20.000"))
                .tvaApplicable(true)
                .tauxTva(new BigDecimal("0.19"))
                .prixTtcSaisi(false)
                .build();
        Facture invoice = new Facture();
        invoice.setId(invoiceId);
        invoice.setType(TypeFacture.VENTE);
        invoice.setStatut(FactureStatus.VALIDEE);
        invoice.setNumeroFacture("FAC-RETURN-TX-ROLLBACK");
        invoice.setDateEmission(LocalDate.now());
        invoice.setCurrencyCode("TND");
        invoice.setMontantHT(new BigDecimal("20.000"));
        invoice.setTva(new BigDecimal("3.800"));
        invoice.setMontantTTC(new BigDecimal("23.800"));
        invoice.setTauxTva(new BigDecimal("0.19"));
        invoice.setTvaApplicable(true);
        invoice.setMontantPaye(BigDecimal.ZERO);
        invoice.setLignes(new ArrayList<>(List.of(line)));
        invoice.setHistoriqueRetours(new ArrayList<>());
        invoiceWriteService.writeInvoice(invoice);

        when(invoiceWorkflowSupport.trimToNull(any())).thenAnswer(invocation -> {
            String value = invocation.getArgument(0);
            return value == null || value.trim().isEmpty() ? null : value.trim();
        });
        when(invoiceWorkflowSupport.safeAmount(any())).thenAnswer(invocation -> {
            BigDecimal value = invocation.getArgument(0);
            return value == null ? BigDecimal.ZERO : value;
        });
        when(invoiceWorkflowSupport.computeSousTotal(any(), any())).thenAnswer(invocation -> {
            BigDecimal price = invocation.getArgument(0);
            BigDecimal quantity = invocation.getArgument(1);
            return (price == null ? BigDecimal.ZERO : price)
                    .multiply(quantity == null ? BigDecimal.ZERO : quantity);
        });
        when(invoiceWorkflowSupport.normalizeTaxRate(any())).thenAnswer(invocation -> {
            BigDecimal rate = invocation.getArgument(0);
            return rate == null ? BigDecimal.ZERO : rate;
        });
        when(invoiceWorkflowSupport.hasText(any())).thenAnswer(invocation -> {
            String value = invocation.getArgument(0);
            return value != null && !value.isBlank();
        });
        doThrow(new IllegalStateException("simulated session persistence failure"))
                .when(dailySessionService).recordReturn("agent-tx");

        RetourFactureRequest request = RetourFactureRequest.builder()
                .produitId("product-return-tx")
                .unite("PIECE")
                .quantite(1d)
                .ligneIndex(0)
                .localisation("STORE-RETURN-TX")
                .motif("integration rollback proof")
                .build();

        Assertions.assertThrows(RuntimeException.class,
                () -> actualInvoiceReturnService.enregistrerRetour(invoiceId, request, "agent-tx"));

        verify(stockWorkflowFacade, never()).entry(any());
        Assertions.assertEquals(0,
                jdbcTemplate.queryForObject("select count(*) from transaction_probe", Integer.class));
        Assertions.assertTrue(jpaInvoiceReturnRepository.findByInvoice_Id(invoiceId).isEmpty(),
                "Return snapshot must roll back with the failed use case");
        List<InvoiceLineJpa> restoredLines = jpaInvoiceLineRepository.findByInvoice_Id(invoiceId);
        Assertions.assertEquals(1, restoredLines.size());
        Assertions.assertEquals(2d, restoredLines.get(0).getQuantite());
        Assertions.assertEquals(FactureStatus.VALIDEE.name(),
                jpaInvoiceRepository.findById(invoiceId).orElseThrow().getStatut());
    }
}
