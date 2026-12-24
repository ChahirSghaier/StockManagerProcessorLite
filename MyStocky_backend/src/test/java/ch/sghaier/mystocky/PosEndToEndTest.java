package ch.sghaier.mystocky;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FacturePartyRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.services.facture.InvoiceCommandService;
import ch.sghaier.mystocky.services.facture.FactureMapper;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.services.produit.ProduitService;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;

import ch.sghaier.mystocky.dto.produit.StockInfoResponse;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@Disabled("Mongo FactureRepository removed — use JPA")
@DisplayName("E2E POS â€” CrÃ©ation facture â†’ paiement â†’ vÃ©rification stock")
class PosEndToEndTest {

    @Autowired private InvoiceCommandService invoiceCommandService;
    @Autowired private PayInvoiceUseCase payInvoiceUseCase;
    @Autowired private ProduitService produitService;
    @Autowired private StockWriteService stockWriteService;
    @Autowired private JpaProductRepository productRepository;
    @Autowired private JpaProductUnitRepository productUnitRepository;
    @Autowired private JpaCategoryRepository categoryRepository;
    @Autowired private JpaUserRepository userRepository;
    @Autowired private JpaStockLocationRepository stockLocationRepository;
    @Autowired private JpaInvoiceRepository jpaInvoiceRepository;
    private String productId;
    private static final String LOCATION_CODE = "STORE-1";
    private static final String USER_ID = "test-e2e-user";
    private static final double STOCK_QTY = 50.0;
    private static final double SALE_QTY = 2.0;
    private static final BigDecimal UNIT_PRICE = new BigDecimal("15.000");
    private static final String UNIT = "piece";

    @BeforeAll
    static void cleanDb() {
        // cleaned per-test via setUp
    }

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        USER_ID, null,
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
                )
        );

        jpaInvoiceRepository.deleteAll();
        productRepository.deleteAll();
        categoryRepository.deleteAll();
        stockLocationRepository.deleteAll();
        userRepository.deleteAll();

        UserJpa user = new UserJpa();
        user.setId(USER_ID);
        user.setUsername(USER_ID);
        user.setEmail("e2e@test.com");
        user.setNom("E2E Test");
        user.setRole("ADMIN");
        user.setPasswordHash("dummy");
        user.setActif(true);
        user.setDateCreation(LocalDateTime.now());
        userRepository.save(user);

        CategoryJpa cat = new CategoryJpa();
        cat.setId("cat-e2e-pos");
        cat.setNom("E2E Category");
        cat.setActive(true);
        cat.setDateCreation(LocalDateTime.now());
        cat.setDateModification(LocalDateTime.now());
        categoryRepository.save(cat);

        ProductJpa product = new ProductJpa();
        productId = "prod-e2e-001";
        product.setId(productId);
        product.setSku("E2E-SKU-001");
        product.setNom("Produit E2E Test");
        product.setActif(true);
        product.setCategorieId("cat-e2e-pos");
        product.setBaseUnit(UNIT);
        product.setUnitSystem("SIMPLE");
        product.setDateCreation(LocalDateTime.now());
        product.setDateModification(LocalDateTime.now());
        product.setVersion(1);
        productRepository.save(product);

        ProductUnitJpa unit = new ProductUnitJpa();
        unit.setProduct(product);
        unit.setUnitName(UNIT);
        unit.setUnitType("STANDARD");
        unit.setSortOrder(0);
        unit.setMinQuantity(0.0);
        unit.setCreatedAt(LocalDateTime.now());
        unit.setUpdatedAt(LocalDateTime.now());
        productUnitRepository.save(unit);

        StockLocationJpa loc = new StockLocationJpa();
        loc.setId("loc-e2e-store");
        loc.setCode(LOCATION_CODE);
        loc.setLabel("E2E Store");
        loc.setType(LocationType.STORE);
        loc.setActive(true);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        stockLocationRepository.save(loc);

        product.setPrixAchat(BigDecimal.TEN);
        product.setPrixVente(UNIT_PRICE);
        product.setTauxTva(new BigDecimal("0.19"));
        product.setDevise("TND");
        product.setStatut("EN_STOCK");

        product.setBaseUnit(UNIT);
        product.setUnitSystem("SIMPLE");
        productRepository.save(product);

        // Phase 3: write initial stock to StockBalanceJpa
        try {
            stockWriteService.writeStockChange(StockMovementCommand.builder()
                    .produitId(productId)
                    .sku("E2E-SKU-001")
                    .unite(UNIT)
                    .quantite(BigDecimal.valueOf(STOCK_QTY))
                    .type(MovementType.INITIALIZATION)
                    .localisationDestination(LOCATION_CODE)
                    .build());
        } catch (Exception e) {
            throw new RuntimeException("Failed to init StockBalanceJpa", e);
        }
    }

    @Test
    @DisplayName("CrÃ©ation facture avec ligne â†’ validation automatique â†’ paiement â†’ stock vÃ©rifiÃ©")
    void fullPosFlow() {
        // ===== 1. CRÃ‰ER FACTURE AVEC LIGNE =====
        LigneFactureRequest ligne = LigneFactureRequest.builder()
                .produitId(productId)
                .nomProduit("Produit E2E Test")
                .unite(UNIT)
                .quantite(SALE_QTY)
                .prixUnitaire(UNIT_PRICE)
                .localisation(LOCATION_CODE)
                .build();

        CreateFactureRequest createRequest = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture("E2E-TEST-001")
                .dateEmission(LocalDate.now())
                .creationEnAttente(false)
                .acheteur(FacturePartyRequest.builder()
                        .nom("Client Test")
                        .matriculeFiscal("1234567")
                        .build())
                .lignes(List.of(ligne))
                .build();

        FactureResponse created = invoiceCommandService.creerEtTraiterFacture(createRequest, USER_ID);
        assertNotNull(created);
        String invoiceId = created.getId();
        assertNotNull(invoiceId);
        assertNotNull(created.getNumeroFacture());

        // ===== 2. VÃ‰RIFIER VALIDATION AUTOMATIQUE =====
        assertEquals(FactureStatus.VALIDEE, created.getStatut(),
                "Invoice should be auto-validated when creationEnAttente=false");

        // Also persist InvoiceJpa for FK constraint (payment ledger)
        InvoiceJpa invoiceJpa = new InvoiceJpa();
        invoiceJpa.setId(invoiceId);
        invoiceJpa.setType(TypeFacture.VENTE.name());
        invoiceJpa.setNature("VENTE");
        invoiceJpa.setStatut(created.getStatut().name());
        invoiceJpa.setMontantTtc(created.getMontantTTC().doubleValue());
        invoiceJpa.setDateEmission(LocalDateTime.now());
        invoiceJpa.setNumeroFacture(created.getNumeroFacture());
        jpaInvoiceRepository.save(invoiceJpa);

        // ===== 3. PAIEMENT =====
        BigDecimal totalTtc = created.getMontantTTC();
        assertTrue(totalTtc.compareTo(BigDecimal.ZERO) > 0);

        PaiementFactureRequest paiement = new PaiementFactureRequest(
                ModePaiement.ESPECES, totalTtc);

        FactureResponse paid = payInvoice(invoiceId, paiement);

        // ===== 4. VÃ‰RIFICATIONS =====
        assertNotNull(paid);
        assertEquals(FactureStatus.PAYEE, paid.getStatut());

        // Stock dÃ©crÃ©mentÃ© (via JPA Produit)
        StockInfoResponse updatedStock = produitService.getProduit(productId).getStock().get(UNIT);
        assertNotNull(updatedStock);
        assertEquals(BigDecimal.valueOf(STOCK_QTY - SALE_QTY).doubleValue(),
                updatedStock.getQuantiteActuelle().doubleValue(), 0.001,
                "Stock should be decremented by sale quantity");

        // VÃ©rifier idempotence du paiement
        FactureResponse idempotent = payInvoice(invoiceId, paiement);
        assertNotNull(idempotent);
        assertEquals(FactureStatus.PAYEE, idempotent.getStatut());
        // VÃ©rifier que le stock n'a pas Ã©tÃ© dÃ©doublÃ©
        StockInfoResponse stockAfterIdempotent = produitService.getProduit(productId).getStock().get(UNIT);
        assertNotNull(stockAfterIdempotent);
        assertEquals(BigDecimal.valueOf(STOCK_QTY - SALE_QTY).doubleValue(),
                stockAfterIdempotent.getQuantiteActuelle().doubleValue(), 0.001,
                "Stock should NOT be decremented twice by idempotent payment");
    }

    private FactureResponse payInvoice(String invoiceId, PaiementFactureRequest request) {
        return FactureMapper.toResponse(payInvoiceUseCase.execute(new PayInvoiceCommand(
                invoiceId, USER_ID, request.getModePaiement(), request.getMontant(), request.getReference(),
                request.getDateEcheance(), request.getIdempotencyKey())));
    }
}

