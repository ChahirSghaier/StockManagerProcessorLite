package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.MyStockyApplication;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.SessionStatus;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.test.context.TestPropertySource;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(classes = MyStockyApplication.class)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:invoice-stock-lifecycle-testdb;DB_CLOSE_DELAY=-1;MODE=MYSQL"
})
@Transactional
class InvoiceStockLifecycleIntegrationTest {

    @Autowired
    private InvoiceCommandService factureService;

    @Autowired
    private ValidateInvoiceUseCase validateInvoiceUseCase;

    @Autowired
    private PayInvoiceUseCase payInvoiceUseCase;

    @MockBean
    private ReceivingLocationPort unusedReceivingLocationPort;

    @Autowired
    private JpaStockBalanceRepository stockBalanceRepository;

    @Autowired
    private JpaStockMovementRepository stockMovementRepository;

    @Autowired
    private JpaProductRepository productRepository;

    @Autowired
    private JpaStockLocationRepository stockLocationRepository;

    @Autowired
    private JpaAgentDailySessionRepository agentDailySessionRepository;

    @Autowired
    private JpaInvoiceRepository invoiceRepository;

    @Autowired
    private JpaInvoicePaymentRepository invoicePaymentRepository;

    private static final String USER_ID = "test-user-id";
    private static final String PRODUCT_ID = "PROD-LIFECYCLE-1";
    private static final String LOCATION = "STORE";

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        USER_ID, null,
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
                )
        );

        stockMovementRepository.deleteAll();
        stockBalanceRepository.deleteAll();
        productRepository.deleteAll();
        stockLocationRepository.deleteAll();
        agentDailySessionRepository.deleteAll();

        ProductJpa p = new ProductJpa();
        p.setId(PRODUCT_ID);
        p.setNom("Test Prod");
        p.setBaseUnit("PIECE");
        p.setDateCreation(LocalDateTime.now());
        p.setDateModification(LocalDateTime.now());
        productRepository.saveAndFlush(p);

        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(LOCATION);
        loc.setCode(LOCATION);
        loc.setLabel("Main Store");
        loc.setType(LocationType.STORE);
        loc.setKind(LocationKind.STORAGE_AREA);
        loc.setActive(true);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        stockLocationRepository.saveAndFlush(loc);

        // Initialize stock for the test product
        StockBalanceJpa balance = new StockBalanceJpa();
        balance.setProduct(p);
        balance.setLocation(loc);
        balance.setCurrentQuantity(50d);
        balance.setBaseUnit("piece");
        balance.setCreatedAt(LocalDateTime.now());
        balance.setUpdatedAt(LocalDateTime.now());
        stockBalanceRepository.saveAndFlush(balance);
    }

    @Test
    void testDraftInvoiceDoesNotMutateStock() {
        CreateFactureRequest request = createDraftRequest(LOCATION, 5d);
        FactureResponse response = factureService.creerEtTraiterFacture(request, USER_ID);

        assertThat(response.getStatut()).isEqualTo(FactureStatus.EN_ATTENTE);
        assertStockUnchanged();
        
        // Add a line to the draft
        LigneFactureRequest newLine = LigneFactureRequest.builder()
                .produitId(PRODUCT_ID)
                .nomProduit("Produit Test 2")
                .quantite(3d)
                .unite("PIECE")
                .localisation(LOCATION)
                .prixUnitaire(BigDecimal.TEN)
                .build();
                
        response = factureService.ajouterLigne(response.getId(), newLine, USER_ID);
        assertThat(response.getStatut()).isEqualTo(FactureStatus.EN_ATTENTE);
        assertThat(response.getLignes()).hasSize(2);
        
        assertStockUnchanged();

        // Remove a line
        response = factureService.supprimerLigne(response.getId(), 0, USER_ID);
        assertThat(response.getLignes()).hasSize(1);
        
        assertStockUnchanged();

        // Validate the invoice
        response = validateInvoice(response.getId(), true);
        
        assertThat(response.getStatut()).isEqualTo(FactureStatus.VALIDEE);
        
        assertStockUnchanged();

        response = payerFacture(response.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, response.getNetAEncaisser()), USER_ID);
        assertThat(response.getStatut()).isEqualTo(FactureStatus.PAYEE);

        // Stock is decremented only after payment, exactly once.
        List<StockMovementJpa> movements = stockMovementRepository.findAll();
        assertThat(movements).hasSize(1);
        assertThat(movements.get(0).getQuantite()).isEqualTo(3d);
        assertThat(movements.get(0).getType()).isEqualTo("EXIT");
        assertThat(movements.get(0).getOrigin()).isEqualTo("RC2");

        StockBalanceJpa balance = stockBalanceRepository.findAll().get(0);
        assertThat(balance.getCurrentQuantity()).isEqualTo(47d); // 50 - 3
    }

    @Test
    void firstPartialPaymentExitsStockAndLaterPaymentDoesNotRepeatIt() {
        FactureResponse response = factureService.creerEtTraiterFacture(createDraftRequest(LOCATION, 2d), USER_ID);
        response = validateInvoice(response.getId(), true);
        assertStockUnchanged();

        response = payerFacture(response.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, BigDecimal.ONE), USER_ID);
        assertThat(response.getStatut()).isEqualTo(FactureStatus.PARTIELLEMENT_PAYEE);
        assertThat(stockMovementRepository.findAll()).hasSize(1);

        BigDecimal remaining = response.getNetAEncaisser().subtract(response.getMontantPaye());
        payerFacture(response.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, remaining), USER_ID);

        assertThat(stockMovementRepository.findAll()).hasSize(1);
        StockBalanceJpa balance = stockBalanceRepository.findAll().get(0);
        assertThat(balance.getCurrentQuantity()).isEqualTo(48d);
    }

    @Test
    void adminCanPayPendingSaleAndValidationDoesNotExitStockBeforePayment() {
        FactureResponse response = factureService.creerEtTraiterFacture(createDraftRequest(LOCATION, 5d), USER_ID);
        assertThat(response.getStatut()).isEqualTo(FactureStatus.EN_ATTENTE);
        assertStockUnchanged();

        response = payerFacture(response.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, response.getNetAEncaisser()), USER_ID);

        assertThat(response.getStatut()).isEqualTo(FactureStatus.PAYEE);
        assertThat(stockMovementRepository.findAll()).hasSize(1);
        assertThat(stockMovementRepository.findAll().get(0).getType()).isEqualTo("EXIT");
        assertThat(stockBalanceRepository.findAll().get(0).getCurrentQuantity()).isEqualTo(45d);

        payerFacture(response.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, response.getNetAEncaisser()), USER_ID);
        assertThat(invoicePaymentRepository.findByInvoice_Id(response.getId())).hasSize(1);
        assertThat(stockMovementRepository.findAll()).hasSize(1);
    }

    @Test
    void agentCannotPayPendingSaleWithoutSessionAndInvoiceRemainsUntouched() {
        authenticateAs("ROLE_AGENT");
        FactureResponse response = factureService.creerEtTraiterFacture(createDraftRequest(LOCATION, 5d), USER_ID);
        String invoiceId = response.getId();
        BigDecimal amount = response.getNetAEncaisser();

        assertThat(response.getStatut()).isEqualTo(FactureStatus.EN_ATTENTE);
        assertThat(invoiceRepository.findById(invoiceId).orElseThrow().getSessionId()).isNull();
        assertThrows(IllegalStateException.class,
                () -> validateInvoiceUseCase.execute(new ValidateInvoiceCommand(invoiceId, USER_ID, false)));
        assertThrows(ch.sghaier.mystocky.exception.ConflictException.class,
                () -> payerFacture(invoiceId,
                        new PaiementFactureRequest(ModePaiement.ESPECES, amount), USER_ID));

        assertThat(invoiceRepository.findById(invoiceId).orElseThrow().getStatut()).isEqualTo("EN_ATTENTE");
        assertThat(invoicePaymentRepository.findByInvoice_Id(invoiceId)).isEmpty();
        assertStockUnchanged();
    }

    @Test
    void agentMustValidateWithinAttachedOpenSessionBeforePaymentAndExit() {
        authenticateAs("ROLE_AGENT");
        AgentDailySessionJpa session = openAgentSession(USER_ID);
        FactureResponse response = factureService.creerEtTraiterFacture(createDraftRequest(LOCATION, 5d), USER_ID);
        String invoiceId = response.getId();

        assertThat(invoiceRepository.findById(invoiceId).orElseThrow().getSessionId()).isEqualTo(session.getId());
        response = validateInvoice(invoiceId, false);
        assertThat(response.getStatut()).isEqualTo(FactureStatus.VALIDEE);
        assertStockUnchanged();

        response = payerFacture(invoiceId,
                new PaiementFactureRequest(ModePaiement.ESPECES, response.getNetAEncaisser()), USER_ID);

        assertThat(response.getStatut()).isEqualTo(FactureStatus.PAYEE);
        assertThat(stockMovementRepository.findAll()).hasSize(1);
        assertThat(stockMovementRepository.findAll().get(0).getType()).isEqualTo("EXIT");
        assertThat(stockBalanceRepository.findAll().get(0).getCurrentQuantity()).isEqualTo(45d);
        assertThat(invoicePaymentRepository.findByInvoice_Id(invoiceId)).hasSize(1);
    }
    
    @Test
    void testDirectCreationWithoutLocationFailsAndRollsBack() {
        CreateFactureRequest request = createDraftRequest("", 5d);
        request.setCreationEnAttente(false); // Direct validation
        
        // Since VenteProcessor throws an exception for missing location, it should rollback
        assertThrows(IllegalStateException.class, () -> {
            factureService.creerEtTraiterFacture(request, USER_ID);
        });
        
        assertStockUnchanged();
    }
    
    @Test
    void testDraftValidationWithoutLocationFailsAndRollsBack() {
        CreateFactureRequest request = createDraftRequest("", 5d);
        FactureResponse response = factureService.creerEtTraiterFacture(request, USER_ID);
        
        assertThat(response.getStatut()).isEqualTo(FactureStatus.EN_ATTENTE);
        assertStockUnchanged();
        
        String invoiceId = response.getId();
        
        // Validation should fail due to missing location
        assertThrows(IllegalStateException.class, () -> {
            validateInvoiceUseCase.execute(new ValidateInvoiceCommand(invoiceId, USER_ID, true));
        });
        
        assertStockUnchanged();
    }

    private void assertStockUnchanged() {
        List<StockMovementJpa> movements = stockMovementRepository.findAll();
        assertThat(movements).isEmpty();

        StockBalanceJpa balance = stockBalanceRepository.findAll().get(0);
        assertThat(balance.getCurrentQuantity()).isEqualTo(50d);
    }

    private FactureResponse validateInvoice(String invoiceId, boolean admin) {
        return FactureMapper.toResponse(validateInvoiceUseCase.execute(
                new ValidateInvoiceCommand(invoiceId, USER_ID, admin)));
    }

    private FactureResponse payerFacture(String invoiceId, PaiementFactureRequest request, String actorId) {
        return FactureMapper.toResponse(payInvoiceUseCase.execute(new PayInvoiceCommand(
                invoiceId, actorId, request.getModePaiement(), request.getMontant(), request.getReference(),
                request.getDateEcheance(), request.getIdempotencyKey())));
    }

    private CreateFactureRequest createDraftRequest(String location, double quantity) {
        CreateFactureRequest req = new CreateFactureRequest();
        req.setTypeFacture(TypeFacture.VENTE);
        req.setCreationEnAttente(true);
        req.setDateEmission(LocalDate.now());
        req.setNumeroFacture("TEST-INV-" + System.currentTimeMillis());

        LigneFactureRequest ligne = LigneFactureRequest.builder()
                .produitId(PRODUCT_ID)
                .nomProduit("Produit Test")
                .quantite(quantity)
                .unite("PIECE")
                .localisation(location)
                .prixUnitaire(BigDecimal.TEN)
                .build();
        req.setLignes(List.of(ligne));

        return req;
    }

    private void authenticateAs(String authority) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        USER_ID, null, List.of(new SimpleGrantedAuthority(authority))));
    }

    private AgentDailySessionJpa openAgentSession(String agentId) {
        LocalDateTime now = LocalDateTime.now();
        AgentDailySessionJpa session = new AgentDailySessionJpa();
        session.setId("agent-session-" + System.nanoTime());
        session.setAgentId(agentId);
        session.setSessionDate(LocalDate.now());
        session.setStatus(SessionStatus.OPEN);
        session.setOpenedAt(now);
        session.setCreatedAt(now);
        session.setUpdatedAt(now);
        return agentDailySessionRepository.saveAndFlush(session);
    }
}
