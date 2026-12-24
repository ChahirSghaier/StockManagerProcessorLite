package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.MyStockyApplication;
import ch.sghaier.mystocky.services.produit.ProduitService;
import ch.sghaier.mystocky.procurement.internal.SupplierService;
import ch.sghaier.mystocky.returns.domain.ReturnDirection;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.internal.ReturnService;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Flux stock de la facture (JPA) : creation vente/achat, annulation et retour
 * doivent synchroniser le stock sur la localisation resolue.
 */
@SpringBootTest(classes = MyStockyApplication.class)
class FactureSaleStockFlowIntegrationTest {

    @Autowired
    private FactureService factureService;
    @Autowired
    private CancelInvoiceUseCase cancelInvoiceUseCase;
    @Autowired
    private PayInvoiceUseCase payInvoiceUseCase;
    @MockBean
    private ReceivingLocationPort receivingLocationPort;
    @Autowired
    private ProduitService produitService;
    @Autowired
    private JpaCategoryRepository jpaCategoryRepository;

    @Autowired
    private JpaCompanySettingsRepository companySettingsRepository;

    @Autowired
    private JpaInvoiceRepository jpaInvoiceRepository;

    @Autowired
    private JpaStockMovementRepository jpaStockMovementRepository;

    @Autowired
    private SupplierService supplierService;

    @Autowired
    private ReturnService returnService;

    private String testSupplierId;

    @Autowired
    private JpaStockLocationRepository jpaStockLocationRepository;

    private final List<String> createdFactureIds = new ArrayList<>();
    private final List<String> createdProduitIds = new ArrayList<>();
    private final List<String> createdCategorieIds = new ArrayList<>();
    private final List<String> createdLocationIds = new ArrayList<>();

    @BeforeEach
    void ensureLocations() {
        ensureFiscalConfiguration();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "user-sale-flow", null,
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
                )
        );
        ensureLocation("MAGASIN", LocationType.STORE);
        testSupplierId = supplierService.create(
                "Fournisseur Test Integration", "SUP-INT-" + UUID.randomUUID(), "12345678A", null, null
        ).toString();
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
        for (String produitId : createdProduitIds) {
            jpaStockMovementRepository.findByProduct_Id(produitId, PageRequest.of(0, 500))
                    .getContent()
                    .forEach(movement -> jpaStockMovementRepository.deleteById(movement.getId()));
        }

        createdProduitIds.forEach(id -> {
            try {
                produitService.deleteProduit(id, "cleanup-test");
            } catch (Exception ignored) {
                // Ignore cleanup failures for already deleted entities.
            }
        });
        createdCategorieIds.forEach(jpaCategoryRepository::deleteById);
        createdLocationIds.forEach(jpaStockLocationRepository::deleteById);

        createdFactureIds.clear();
        createdProduitIds.clear();
        createdCategorieIds.clear();
        createdLocationIds.clear();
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
        createdLocationIds.add(location.getId());
    }

    @Test
    void venteLifecycleExitsStockAfterPaymentAndRestoresOnCancellation() {
        String userId = "user-sale-flow";
        String categorieId = createCategorie("CAT-SALE-FLOW");

        ProduitResponse produit = produitService.createProduit(
                buildProduitRequest(
                        "SKU-SALE-" + UUID.randomUUID(),
                        "Produit Vente",
                        categorieId,
                        new BigDecimal("100")
                ),
                userId
        );
        createdProduitIds.add(produit.getId());
        initializeStock(produit.getId(), "piece", "100", userId);

        assertStockQuantity(produit.getId(), "piece", "100");

        CreateFactureRequest createRequest = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture("VENTE-" + UUID.randomUUID())
                .fournisseur("Client Test")
                .dateEmission(LocalDate.now())
                .lignes(List.of(venteLine(produit.getId(), "piece", 5d)))
                .build();

        FactureResponse createdFacture = factureService.creerEtTraiterFacture(createRequest, userId, false);
        createdFactureIds.add(createdFacture.getId());

        assertEquals(FactureStatus.VALIDEE, createdFacture.getStatut());
        assertStockQuantity(produit.getId(), "piece", "100");

        createdFacture = payer(createdFacture, userId);
        assertStockQuantity(produit.getId(), "piece", "95");
        assertLatestMovement(produit.getId(), "EXIT", "5");

        cancelInvoiceUseCase.execute(new CancelInvoiceCommand(createdFacture.getId(), "Test annulation", userId));

        assertStockQuantity(produit.getId(), "piece", "100");
        assertLatestMovement(produit.getId(), "ENTRY", "5");
    }

    @Test
    void unknownSaleUnitRollsBackBeforeInvoiceOrStockMovementIsPersisted() {
        String userId = "user-sale-unit-reject";
        String categoryId = createCategorie("CAT-UNIT-REJECT");
        ProduitResponse product = produitService.createProduit(
                buildProduitRequest("SKU-UNIT-REJECT-" + UUID.randomUUID(), "Produit unité invalide", categoryId,
                        new BigDecimal("100")),
                userId
        );
        createdProduitIds.add(product.getId());
        initializeStock(product.getId(), "piece", "100", userId);
        long movementsBefore = jpaStockMovementRepository.findByProduct_Id(product.getId(), PageRequest.of(0, 500))
                .getTotalElements();
        String invoiceNumber = "VENTE-UNIT-REJECT-" + UUID.randomUUID();
        CreateFactureRequest request = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture(invoiceNumber)
                .fournisseur("Client test")
                .dateEmission(LocalDate.now())
                .creationEnAttente(true)
                .lignes(List.of(venteLine(product.getId(), "unit-non-configured", 2d)))
                .build();

        assertThrows(IllegalArgumentException.class,
                () -> factureService.creerEtTraiterFacture(request, userId, false));

        assertTrue(jpaInvoiceRepository.findByNumeroFacture(invoiceNumber).isEmpty());
        assertEquals(movementsBefore, jpaStockMovementRepository
                .findByProduct_Id(product.getId(), PageRequest.of(0, 500)).getTotalElements());
        assertStockQuantity(product.getId(), "piece", "100");
    }

    @Test
    void configuredZeroTtcIsPersistedAsARealPriceWithoutPaymentOrExit() {
        String userId = "user-zero-ttc";
        String categoryId = createCategorie("CAT-ZERO-TTC");
        CreateProduitRequest productRequest = buildProduitRequest(
                "SKU-ZERO-TTC-" + UUID.randomUUID(), "Produit gratuit", categoryId, new BigDecimal("1"));
        productRequest.getPricingInfo().setTvaApplicable(true);
        productRequest.getPricingInfo().setTauxTva(new BigDecimal("0.19"));
        ProduitResponse product = produitService.createProduit(productRequest, userId);
        createdProduitIds.add(product.getId());
        initializeStock(product.getId(), "piece", "1", userId);
        long movementsBefore = jpaStockMovementRepository.findByProduct_Id(product.getId(), PageRequest.of(0, 500))
                .getTotalElements();
        String invoiceNumber = "VENTE-ZERO-TTC-" + UUID.randomUUID();
        LigneFactureRequest zeroPriceLine = LigneFactureRequest.builder()
                .produitId(product.getId())
                .nomProduit("Produit gratuit")
                .quantite(1d)
                .unite("piece")
                .localisation("MAGASIN")
                .prixUnitaire(BigDecimal.ZERO)
                .sousTotal(BigDecimal.ZERO)
                .prixTtcSaisi(true)
                .build();
        CreateFactureRequest request = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture(invoiceNumber)
                .fournisseur("Client test")
                .dateEmission(LocalDate.now())
                .creationEnAttente(true)
                .lignes(List.of(zeroPriceLine))
                .build();

        FactureResponse invoice = factureService.creerEtTraiterFacture(request, userId, false);
        createdFactureIds.add(invoice.getId());

        assertEquals(FactureStatus.EN_ATTENTE, invoice.getStatut());
        assertEquals(0, invoice.getLignes().get(0).getPrixUnitaire().compareTo(BigDecimal.ZERO));
        assertTrue(Boolean.TRUE.equals(invoice.getLignes().get(0).getPrixTtcSaisi()));
        assertTrue(invoice.getHistoriquePaiements() == null || invoice.getHistoriquePaiements().isEmpty());
        assertEquals(movementsBefore, jpaStockMovementRepository
                .findByProduct_Id(product.getId(), PageRequest.of(0, 500)).getTotalElements());
        assertStockQuantity(product.getId(), "piece", "1");
    }

    @Test
    void achatLifecycleShouldEntryStockOnCreationAndRestoreOnCancellation() {
        String userId = "user-achat-flow";
        String categorieId = createCategorie("CAT-ACHAT-FLOW");

        ProduitResponse produit = produitService.createProduit(
                buildProduitRequest(
                        "SKU-ACHAT-" + UUID.randomUUID(),
                        "Produit Achat",
                        categorieId,
                        new BigDecimal("50")
                ),
                userId
        );
        createdProduitIds.add(produit.getId());
        initializeStock(produit.getId(), "piece", "50", userId);

        assertStockQuantity(produit.getId(), "piece", "50");

        CreateFactureRequest createRequest = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture("ACHAT-" + UUID.randomUUID())
                .fournisseurId(testSupplierId)
                .dateEmission(LocalDate.now())
                .lignes(List.of(achatLine(produit.getId(), "piece", 10d)))
                .build();

        FactureResponse createdFacture = factureService.creerEtTraiterFacture(createRequest, userId, false);
        createdFactureIds.add(createdFacture.getId());

        assertEquals(FactureStatus.VALIDEE, createdFacture.getStatut());
        assertStockQuantity(produit.getId(), "piece", "60");
        assertLatestMovement(produit.getId(), "ENTRY", "10");

        cancelInvoiceUseCase.execute(new CancelInvoiceCommand(createdFacture.getId(), "Test annulation", userId));

        assertStockQuantity(produit.getId(), "piece", "50");
        assertLatestMovement(produit.getId(), "EXIT", "10");
    }

    @Test
    void venteReturnShouldRestoreStockAfterPayment() {
        String userId = "user-return-flow";
        String categorieId = createCategorie("CAT-RETURN-FLOW");

        ProduitResponse produit = produitService.createProduit(
                buildProduitRequest(
                        "SKU-RETURN-" + UUID.randomUUID(),
                        "Produit Retour",
                        categorieId,
                        new BigDecimal("20")
                ),
                userId
        );
        createdProduitIds.add(produit.getId());
        initializeStock(produit.getId(), "piece", "20", userId);

        FactureResponse vente = factureService.creerEtTraiterFacture(
                CreateFactureRequest.builder()
                        .typeFacture(TypeFacture.VENTE)
                        .numeroFacture("VENTE-RET-" + UUID.randomUUID())
                        .fournisseur("Client Retour")
                        .dateEmission(LocalDate.now())
                        .lignes(List.of(venteLine(produit.getId(), "piece", 8d)))
                        .build(),
                userId,
                false
        );
        createdFactureIds.add(vente.getId());

        vente = payer(vente, userId);
        assertStockQuantity(produit.getId(), "piece", "12");

        FactureResponse afterReturn = factureService.enregistrerRetour(
                vente.getId(),
                RetourFactureRequest.builder()
                        .produitId(produit.getId())
                        .quantite(3d)
                        .unite("piece")
                        .localisation("MAGASIN")
                        .build(),
                userId
        );

        assertTrue(afterReturn.getHistoriqueRetours() != null && !afterReturn.getHistoriqueRetours().isEmpty());
        assertStockQuantity(produit.getId(), "piece", "12");

        String sourceInvoiceReturnId = afterReturn.getHistoriqueRetours().get(0).getId();
        String originalMovementId = jpaStockMovementRepository.findByProduct_Id(produit.getId()).stream()
                .sorted(Comparator.comparing(StockMovementJpa::getTimestamp).reversed())
                .findFirst()
                .orElseThrow()
                .getId();
        ReturnOrderId physicalReturnId = returnService.create(
                ReturnDirection.CUSTOMER_RETURN,
                "MAGASIN",
                List.of(new ReturnOrderLine(produit.getId(), "piece", 3d, originalMovementId,
                        "demo test physical stock return", sourceInvoiceReturnId)),
                userId);
        returnService.confirm(physicalReturnId);
        ReturnService.CompleteResult physicalReturn = returnService.complete(physicalReturnId);

        assertTrue(physicalReturn.success(), physicalReturn.errorMessage());
        assertStockQuantity(produit.getId(), "piece", "15");
        assertLatestMovement(produit.getId(), "IN", "3");
    }

    @Test
    void validatedAchatShouldRejectDeletionWhenStockConsumed() {
        String userId = "user-achat-rollback";
        String categorieId = createCategorie("CAT-ACHAT-ROLLBACK");

        ProduitResponse produit = produitService.createProduit(
                buildProduitRequest(
                        "SKU-ACHAT-RB-" + UUID.randomUUID(),
                        "Produit Achat Rollback",
                        categorieId,
                        new BigDecimal("10")
                ),
                userId
        );
        createdProduitIds.add(produit.getId());
        initializeStock(produit.getId(), "piece", "10", userId);

        FactureResponse achat = factureService.creerEtTraiterFacture(
                CreateFactureRequest.builder()
                        .typeFacture(TypeFacture.ACHAT)
                        .numeroFacture("ACHAT-RB-" + UUID.randomUUID())
                        .fournisseurId(testSupplierId)
                        .dateEmission(LocalDate.now())
                        .lignes(List.of(achatLine(produit.getId(), "piece", 5d)))
                        .build(),
                userId,
                false
        );
        createdFactureIds.add(achat.getId());

        FactureResponse vente = factureService.creerEtTraiterFacture(
                CreateFactureRequest.builder()
                        .typeFacture(TypeFacture.VENTE)
                        .numeroFacture("VENTE-RB-" + UUID.randomUUID())
                        .fournisseur("Client RB")
                        .dateEmission(LocalDate.now())
                        .lignes(List.of(venteLine(produit.getId(), "piece", 12d)))
                        .build(),
                userId,
                false
        );
        payer(vente, userId);

        assertStockQuantity(produit.getId(), "piece", "3");

        assertThrows(ConflictException.class, () -> factureService.supprimerFacture(achat.getId(), userId));
        assertStockQuantity(produit.getId(), "piece", "3");
    }

    private FactureResponse payer(FactureResponse facture, String userId) {
        PaiementFactureRequest request = new PaiementFactureRequest(
                ModePaiement.ESPECES, facture.getNetAEncaisser());
        return FactureMapper.toResponse(payInvoiceUseCase.execute(new PayInvoiceCommand(
                facture.getId(), userId, request.getModePaiement(), request.getMontant(), request.getReference(),
                request.getDateEcheance(), request.getIdempotencyKey())));
    }

    private void initializeStock(String produitId, String unite, String quantite, String userId) {
        produitService.adjustStock(
                produitId,
                AdjustStockRequest.builder()
                        .unite(unite)
                        .quantiteDelta(new BigDecimal(quantite))
                        .quantiteMin(new BigDecimal("10"))
                        .quantiteMax(new BigDecimal("500"))
                        .localisation("MAGASIN")
                        .operationType("INITIALIZATION")
                        .build(),
                userId,
                null
        );
    }

    private String createCategorie(String prefix) {
        CategoryJpa categorie = new CategoryJpa();
        categorie.setId(UUID.randomUUID().toString());
        categorie.setName(prefix + "-" + UUID.randomUUID());
        categorie.setDescription("Categorie test facture/stock");
        categorie.setActive(true);
        CategoryJpa saved = jpaCategoryRepository.save(categorie);
        createdCategorieIds.add(saved.getId());
        return saved.getId();
    }

    private void assertLatestMovement(String produitId, String expectedType, String expectedQuantity) {
        List<StockMovementJpa> movements = jpaStockMovementRepository
                .findByProduct_Id(produitId)
                .stream()
                .sorted(Comparator.comparing(StockMovementJpa::getTimestamp).reversed())
                .toList();

        assertTrue(!movements.isEmpty(), "Aucun mouvement stock enregistre pour le produit " + produitId);

        StockMovementJpa latest = movements.get(0);
        assertEquals(expectedType, latest.getType());
        assertEquals(0, BigDecimal.valueOf(latest.getQuantite()).compareTo(new BigDecimal(expectedQuantity)));
    }

    private CreateProduitRequest buildProduitRequest(
            String sku,
            String nom,
            String categorieId,
            BigDecimal quantiteInitiale
    ) {
        return CreateProduitRequest.builder()
                .sku(sku)
                .nom(nom)
                .description("Produit test flow facture/stock")
                .categorieId(categorieId)
                .taxCode("EXO_0")
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(new BigDecimal("10"))
                        .prixVente(new BigDecimal("15"))
                        .devise("TND")
                        .build())
                .codeBarres("CB-" + UUID.randomUUID())
                .build();
    }

    private LigneFactureRequest venteLine(String produitId, String unite, double quantite) {
        BigDecimal q = BigDecimal.valueOf(quantite);
        BigDecimal prix = new BigDecimal("12");
        return LigneFactureRequest.builder()
                .produitId(produitId)
                .nomProduit("Produit Vente")
                .quantite(quantite)
                .unite(unite)
                .prixUnitaire(prix)
                .sousTotal(prix.multiply(q))
                .localisation("MAGASIN")
                .build();
    }

    private LigneFactureRequest achatLine(String produitId, String unite, double quantite) {
        BigDecimal q = BigDecimal.valueOf(quantite);
        BigDecimal prix = new BigDecimal("9");
        return LigneFactureRequest.builder()
                .produitId(produitId)
                .nomProduit("Produit Achat")
                .quantite(quantite)
                .unite(unite)
                .prixUnitaire(prix)
                .sousTotal(prix.multiply(q))
                .localisation("MAGASIN")
                .build();
    }

    private void assertStockQuantity(String produitId, String unite, String expected) {
        ProduitResponse produit = produitService.getProduit(produitId);

        assertTrue(produit.getStock() != null && produit.getStock().containsKey(unite));
        assertEquals(
                0,
                produit.getStock().get(unite).getQuantiteActuelle().compareTo(new BigDecimal(expected))
        );
    }
}
