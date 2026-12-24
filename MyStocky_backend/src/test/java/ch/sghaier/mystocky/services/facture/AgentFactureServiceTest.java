package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.dto.facture.CreateFactureAgentRequest;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.services.NotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@org.mockito.junit.jupiter.MockitoSettings(strictness = org.mockito.quality.Strictness.LENIENT)
class AgentFactureServiceTest {

    @Mock
    private InvoiceWriteService invoiceWriteService;
    @Mock
    private FactureRepository factureRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private FactureProcessorFactory processorFactory;
    @Mock
    private FactureProcessor processor;
    @Mock
    private FactureDigitalSignatureService factureDigitalSignatureService;
    @Mock
    private FactureTaxService factureTaxService;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository companySettingsRepository;
    @Mock
    private ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository jpaInvoiceRepository;
    @Mock
    private JpaInvoiceLineRepository jpaInvoiceLineRepository;
    @Mock
    private JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    @Mock
    private JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    @Spy
    private InvoiceMapper invoiceMapper = new InvoiceMapper();
    private FactureTotalsService factureTotalsService;

    private AgentFactureService agentFactureService;

    @BeforeEach
    void setUp() {
        when(companySettingsRepository.findAll()).thenReturn(List.of());
        ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry registry = new ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry();
        ch.sghaier.mystocky.fiscal.tax.TaxApplicationService realTaxService = new ch.sghaier.mystocky.fiscal.tax.TaxApplicationService(registry, companySettingsRepository);
        factureTotalsService = spy(new FactureTotalsService(realTaxService));
    }

    private AgentFactureService createService() {
        return new AgentFactureService(
                factureRepository,
                processorFactory,
                factureDigitalSignatureService,
                factureTotalsService,
                factureTaxService
        );
    }

    @Test
    void creerDepuisSaisieShouldProcessAndSaveWithVenteProcessor() {
        agentFactureService = createService();

        CreateFactureAgentRequest request = new CreateFactureAgentRequest();
        request.setNumeroFacture("FAC-001");
        request.setFournisseur("Client Test");
        request.setDateEmission(LocalDate.now());
        request.setTvaIncluse(true);
        request.setTauxTva(19d);
        request.setLignes(List.of(
                LigneFactureRequest.builder()
                        .produitId("prod-1")
                        .nomProduit("Produit Test")
                        .quantite(2d)
                        .unite("u")
                        .prixUnitaire(new BigDecimal("10"))
                        .sousTotal(new BigDecimal("20"))
                        .build()
        ));

        when(processorFactory.getProcessor(TypeFacture.VENTE)).thenReturn(processor);
        when(factureRepository.save(any(Facture.class))).thenAnswer(invocation -> {
            Facture f = invocation.getArgument(0);
            f.setId("fact-1");
            return f;
        });

        Facture saved = agentFactureService.creerDepuisSaisie(request, "agent-1");

        ArgumentCaptor<Facture> factureCaptor = ArgumentCaptor.forClass(Facture.class);
        verify(processorFactory).getProcessor(TypeFacture.VENTE);
        verify(processor).validateBeforePayment(factureCaptor.capture(), eq("agent-1"));
        verify(factureDigitalSignatureService).refreshSignature(any(Facture.class), eq("agent-1"), eq("AGENT_CREATE_FACTURE"));
        verify(factureRepository).save(any(Facture.class));

        Facture processed = factureCaptor.getValue();
        assertEquals(TypeFacture.VENTE, processed.getType());
        assertEquals("agent-1", processed.getAgentId());
        assertEquals("fact-1", saved.getId());
    }
}
