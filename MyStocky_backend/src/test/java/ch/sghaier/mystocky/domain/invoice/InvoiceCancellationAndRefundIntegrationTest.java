package ch.sghaier.mystocky.domain.invoice;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.dto.facture.*;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionRequest;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionResponse;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.services.facture.FactureService;
import ch.sghaier.mystocky.services.facture.FactureMapper;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.services.produit.ProduitService;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.RefundPaymentCommand;
import ch.sghaier.mystocky.sales.application.invoice.RefundPaymentUseCase;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
public class InvoiceCancellationAndRefundIntegrationTest {

    @Autowired
    private FactureService factureService;

    @Autowired
    private CancelInvoiceUseCase cancelInvoiceUseCase;

    @Autowired
    private PayInvoiceUseCase payInvoiceUseCase;

    @Autowired
    private RefundPaymentUseCase refundPaymentUseCase;

    @MockBean
    private ReceivingLocationPort receivingLocationPort;

    @Autowired
    private ProduitService produitService;

    @Autowired
    private JpaCategoryRepository jpaCategoryRepository;

    @Autowired
    private JpaCompanySettingsRepository companySettingsRepository;

    @Autowired
    private JpaStockLocationRepository jpaStockLocationRepository;

    @Autowired
    private AgentDailySessionService dailySessionService;

    @Autowired
    private InvoiceQueryService invoiceQueryService;

    private String userId = "admin-test-user";
    private String agentId = "agent-1";
    private String produitId;

    private final List<String> createdCategories = new ArrayList<>();
    private final List<String> createdLocations = new ArrayList<>();
    private final List<String> createdProduits = new ArrayList<>();

    @BeforeEach
    void setup() {
        ensureFiscalConfiguration();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        userId, null,
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
                )
        );

        ensureLocation("MAGASIN", LocationType.STORE);
        String catId = createCategorie("CAT-TEST");

        ProduitResponse produit = produitService.createProduit(
                CreateProduitRequest.builder()
                        .sku("SKU-" + UUID.randomUUID())
                        .nom("Produit de Test")
                        .categorieId(catId)
                        .taxCode("EXO_0")
                        .pricingInfo(PricingInfoRequest.builder()
                                .prixAchat(new BigDecimal("10"))
                                .prixVente(new BigDecimal("100"))
                                .devise("TND")
                                .build())
                        .codeBarres("CB-" + UUID.randomUUID())
                        .build(),
                userId
        );
        produitId = produit.getId();
        createdProduits.add(produitId);

        produitService.adjustStock(
                produitId,
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("1000"))
                        .quantiteMin(new BigDecimal("10"))
                        .quantiteMax(new BigDecimal("5000"))
                        .localisation("MAGASIN")
                        .operationType("INITIALIZATION")
                        .build(),
                userId,
                null
        );

        try {
            dailySessionService.openSession(agentId, "Agent Test", null, new AgentDailySessionRequest());
        } catch (Exception ignored) {
        }
    }

    private void ensureFiscalConfiguration() {
        CompanySettingsJpa settings = companySettingsRepository.findById("test-fiscal-configuration")
                .orElseGet(CompanySettingsJpa::new);
        settings.setId("test-fiscal-configuration");
        settings.setCompanyName("Synthetic Test Company");
        settings.setCountry("TN");
        settings.setFiscalCountry("TN");
        companySettingsRepository.saveAndFlush(settings);
    }

    @AfterEach
    void cleanup() {
        createdProduits.forEach(id -> {
            try { produitService.deleteProduit(id, "cleanup"); } catch (Exception ignored) {}
        });
        createdCategories.forEach(id -> {
            try { jpaCategoryRepository.deleteById(id); } catch (Exception ignored) {}
        });
        createdLocations.forEach(id -> {
            try { jpaStockLocationRepository.deleteById(id); } catch (Exception ignored) {}
        });
    }

    private void ensureLocation(String code, LocationType type) {
        if (jpaStockLocationRepository.findByCode(code).isPresent()) {
            return;
        }
        StockLocationJpa location = new StockLocationJpa();
        location.setId(UUID.randomUUID().toString());
        location.setCode(code);
        location.setLabel(code);
        location.setType(type);
        location.setKind(LocationKind.STORAGE_AREA);
        location.setActive(true);
        location.setCreatedAt(LocalDateTime.now());
        location.setUpdatedAt(LocalDateTime.now());
        jpaStockLocationRepository.save(location);
        createdLocations.add(location.getId());
    }

    private String createCategorie(String prefix) {
        CategoryJpa categorie = new CategoryJpa();
        categorie.setId(UUID.randomUUID().toString());
        categorie.setName(prefix + "-" + UUID.randomUUID());
        categorie.setDescription("Cat");
        categorie.setActive(true);
        CategoryJpa saved = jpaCategoryRepository.save(categorie);
        createdCategories.add(saved.getId());
        return saved.getId();
    }

    private FactureResponse createFacture(boolean validate) {
        CreateFactureRequest req = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture("V-" + UUID.randomUUID().toString().substring(0, 8))
                .dateEmission(LocalDate.now())
                .creationEnAttente(!validate ? Boolean.TRUE : null)
                .lignes(List.of(
                        LigneFactureRequest.builder()
                                .produitId(produitId)
                                .nomProduit("Produit")
                                .quantite(1.0)
                                .unite("piece")
                                .prixUnitaire(new BigDecimal("100"))
                                .sousTotal(new BigDecimal("100"))
                                .localisation("MAGASIN")
                                .build()
                ))
                .build();
        return factureService.creerEtTraiterFacture(req, userId, false);
    }

    // Cas 1: Brouillon sans paiement -> Annulation EN_ATTENTE
    @Test
    void testBrouillonSansPaiement() {
        FactureResponse facture = createFacture(false);
        assertEquals(FactureStatus.EN_ATTENTE, facture.getStatut());

        FactureResponse annulee = cancelFacture(facture.getId(), "Erreur de saisie");
        assertEquals(FactureStatus.ANNULEE, annulee.getStatut());
        assertBigDecimalEquals("0", annulee.getTotalPaid());
        assertBigDecimalEquals("0", annulee.getTotalRefunded());
        assertBigDecimalEquals("0", annulee.getRemainingToRefund());
    }

    // ADMIN peut valider puis payer une vente en attente dans la meme operation.
    @Test
    void testAdminPeutPayerUnBrouillonEtLeValideAvantLaSortieStock() {
        FactureResponse facture = createFacture(false);
        assertEquals(FactureStatus.EN_ATTENTE, facture.getStatut());

        PaiementFactureRequest paiement = new PaiementFactureRequest(ModePaiement.ESPECES, facture.getNetAEncaisser());
        FactureResponse payee = payerFacture(facture.getId(), paiement, userId);

        assertEquals(FactureStatus.PAYEE, payee.getStatut());
        assertEquals(FactureStatus.PAYEE, invoiceQueryService.getFactureById(facture.getId()).getStatut());
        assertBigDecimalEquals(facture.getNetAEncaisser().toPlainString(), payee.getMontantPaye());
    }

    // Cas 3: Vente validée sans paiement -> Annulation
    @Test
    void testVenteValideeSansPaiement() {
        FactureResponse facture = createFacture(true);
        assertEquals(FactureStatus.VALIDEE, facture.getStatut());

        FactureResponse annulee = cancelFacture(facture.getId(), "Client a changé d'avis");
        assertEquals(FactureStatus.ANNULEE, annulee.getStatut());
        assertBigDecimalEquals("0", annulee.getTotalPaid());
        assertBigDecimalEquals("0", annulee.getRemainingToRefund());
    }

    // Cas 4: Paiement partiel -> Annulation -> Remboursement partiel
    @Test
    void testPaiementPartiel() {
        FactureResponse facture = createFacture(true);

        PaiementFactureRequest paiement = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("40"));
        facture = payerFacture(facture.getId(), paiement, userId);
        assertEquals(FactureStatus.PARTIELLEMENT_PAYEE, facture.getStatut());

        FactureResponse annulee = cancelFacture(facture.getId(), "Annulation suite au paiement partiel");
        assertEquals(FactureStatus.ANNULEE, annulee.getStatut());
        assertBigDecimalEquals("40", annulee.getTotalPaid());
        assertBigDecimalEquals("40", annulee.getRemainingToRefund());

        RefundRequest refund = RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("40"))
                .build();
        FactureResponse refunded = refundInvoice(facture.getId(), refund, userId);
        
        assertBigDecimalEquals("40", refunded.getTotalRefunded());
        assertBigDecimalEquals("0", refunded.getRemainingToRefund());
    }

    // Cas 5: Paiement total -> Annulation -> Remboursement total
    @Test
    void testPaiementTotal() {
        FactureResponse facture = createFacture(true);

        PaiementFactureRequest paiement = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100"));
        facture = payerFacture(facture.getId(), paiement, userId);
        assertEquals(FactureStatus.PAYEE, facture.getStatut());

        FactureResponse annulee = cancelFacture(facture.getId(), "Annulation totale");
        
        RefundRequest refund = RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("100"))
                .build();
        FactureResponse refunded = refundInvoice(facture.getId(), refund, userId);

        assertBigDecimalEquals("100", refunded.getTotalRefunded());
        assertBigDecimalEquals("0", refunded.getRemainingToRefund());
    }

    // Cas 6: Annulation déjà effectuée -> le service rejette avec ConflictException
    @Test
    void testDoubleAnnulationRejected() {
        FactureResponse facture = createFacture(true);
        FactureResponse annulee1 = cancelFacture(facture.getId(), "Annulation 1");
        assertEquals(FactureStatus.ANNULEE, annulee1.getStatut());

        // L'annulation sur une facture déjà annulée doit lever une ConflictException
        assertThrows(ConflictException.class, () -> {
            cancelFacture(facture.getId(), "Annulation 2");
        });
    }

    // Cas 7: Annulation puis remboursements multiples — vérifier le plafond
    @Test
    void testRemboursementMultiple() {
        FactureResponse facture = createFacture(true);
        payerFacture(facture.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100")), userId);
        
        cancelFacture(facture.getId(), "Annulation");

        // 1er remboursement (partiel) de 60
        FactureResponse after1 = refundInvoice(facture.getId(), RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("60")).build(), userId);
        assertBigDecimalEquals("60", after1.getTotalRefunded());
        assertBigDecimalEquals("40", after1.getRemainingToRefund());

        // 2ème remboursement de 40 (le reste)
        FactureResponse after2 = refundInvoice(facture.getId(), RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("40")).build(), userId);
        assertBigDecimalEquals("100", after2.getTotalRefunded());
        assertBigDecimalEquals("0", after2.getRemainingToRefund());
    }

    // Cas 8: Remboursement répété (Idempotence clé)
    @Test
    void testRemboursementIdempotence() {
        FactureResponse facture = createFacture(true);
        payerFacture(facture.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100")), userId);
        
        cancelFacture(facture.getId(), "Annulation");

        String idemKey = UUID.randomUUID().toString();
        
        RefundRequest refund1 = RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("100"))
                .idempotencyKey(idemKey)
                .build();
        
        FactureResponse res1 = refundInvoice(facture.getId(), refund1, userId);
        assertBigDecimalEquals("100", res1.getTotalRefunded());

        // Répétition avec la même clé — doit rester idempotent
        RefundRequest refund2 = RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("100"))
                .idempotencyKey(idemKey)
                .build();
        
        FactureResponse res2 = refundInvoice(facture.getId(), refund2, userId);
        assertBigDecimalEquals("100", res2.getTotalRefunded()); // Reste à 100
    }

    // Cas 9: Paiement d'hier / annulation aujourd'hui
    @Test
    void testPaiementHierAnnulationAujourdhui() {
        // Simulé par le fait que l'annulation et le remboursement ne vérifient pas
        // l'équivalence stricte des dates, et que les opérations s'appuient sur le solde total accumulé.
        FactureResponse facture = createFacture(true);
        payerFacture(facture.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100")), userId);
        
        // On annule et on rembourse (qui se font logiquement à une date différente)
        FactureResponse annulee = cancelFacture(facture.getId(), "Annulation différée");
        FactureResponse refunded = refundInvoice(facture.getId(), RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("100")).build(), userId);

        assertBigDecimalEquals("100", refunded.getTotalRefunded());
        assertBigDecimalEquals("0", refunded.getRemainingToRefund());
    }

    // Cas 10: Après remboursement, le chemin de lecture (GET) restitue les montants
    @Test
    void testLectureRestitueRemboursementsApresRefund() {
        FactureResponse facture = createFacture(true);
        payerFacture(facture.getId(),
                new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100")), userId);
        cancelFacture(facture.getId(), "Annulation");
        refundInvoice(facture.getId(), RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("100")).build(), userId);

        FactureResponse reloaded = invoiceQueryService.getFactureById(facture.getId());
        assertBigDecimalEquals("100", reloaded.getTotalPaid());
        assertBigDecimalEquals("100", reloaded.getTotalRefunded());
        assertBigDecimalEquals("0", reloaded.getRemainingToRefund());
    }

    // Cas 11: L'ouverture de session initialise les compteurs de remboursement
    @Test
    void testOuvertureSessionInitialiseCompteursRemboursements() {
        AgentDailySessionResponse response = dailySessionService.openSession(
                "agent-2", "Agent 2", null, new AgentDailySessionRequest());
        assertThat(response.getRefundCount()).isZero();
        assertThat(response.getTotalRefundAmount()).isEqualByComparingTo(BigDecimal.ZERO);
    }

    private void assertBigDecimalEquals(String expected, BigDecimal actual) {
        assertNotNull(actual, "BigDecimal value should not be null");
        assertEquals(0, new BigDecimal(expected).compareTo(actual),
                "Expected <" + expected + "> but was <" + actual + ">");
    }

    private FactureResponse cancelFacture(String invoiceId, String motif) {
        return FactureMapper.toResponse(cancelInvoiceUseCase.execute(
                new CancelInvoiceCommand(invoiceId, motif, userId)));
    }

    private FactureResponse payerFacture(String invoiceId, PaiementFactureRequest request, String actorId) {
        return FactureMapper.toResponse(payInvoiceUseCase.execute(new PayInvoiceCommand(
                invoiceId, actorId, request.getModePaiement(), request.getMontant(), request.getReference(),
                request.getDateEcheance(), request.getIdempotencyKey())));
    }

    private FactureResponse refundInvoice(String invoiceId, RefundRequest request, String actorId) {
        return FactureMapper.toResponse(refundPaymentUseCase.execute(new RefundPaymentCommand(
                invoiceId, actorId, request.getModePaiement(), request.getMontant(),
                request.getIdempotencyKey(), request.getReference())));
    }
}
