package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.ProduitListResponse;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitPriceJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.dto.produit.MoneyV2PriceDto;
import ch.sghaier.mystocky.dto.produit.MoneyV2PriceMutationRequest;
import ch.sghaier.mystocky.dto.produit.MoneyV2PricingRequest;
import ch.sghaier.mystocky.dto.produit.UnitConversionRuleRequest;
import ch.sghaier.mystocky.dto.produit.UpdateProductUnitHierarchyRequest;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitPriceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsCommand;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsUseCase;
import ch.sghaier.mystocky.product.application.UpdateProductCommand;
import ch.sghaier.mystocky.product.application.UpdateProductUseCase;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingCommand;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.product.domain.PackagingRelation;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.ProductIdentity;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc(addFilters = false)

class ProduitServiceCrudIntegrationTest {

    @Autowired
    private ProduitService produitService;
    @Autowired
    private UpdateProductUseCase updateProductUseCase;
    @Autowired
    private MoneyV2ProductPricingUseCase moneyV2ProductPricingUseCase;
    @Autowired
    private ConfigureProductUnitsUseCase configureProductUnitsUseCase;
    @Autowired
    private JpaProductRepository jpaProductRepository;
    @Autowired
    private JpaProductUnitPriceRepository jpaProductUnitPriceRepository;
    @Autowired
    private JpaCategoryRepository jpaCategoryRepository;
    @Autowired
    private JpaCompanySettingsRepository companySettingsRepository;
    @Autowired
    private JpaStockMovementRepository jpaStockMovementRepository;
    @Autowired
    private JpaStockLocationRepository jpaStockLocationRepository;
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @Autowired
    private PlatformTransactionManager transactionManager;

    private final List<String> createdProduitIds = new ArrayList<>();
    private final List<String> createdCategorieIds = new ArrayList<>();
    private final List<String> createdLocationIds = new ArrayList<>();

    @BeforeEach
    void ensureFiscalConfiguration() {
        companySettingsRepository.deleteAll();
        CompanySettingsJpa settings = new CompanySettingsJpa();
        settings.setId("test-fiscal-configuration");
        settings.setCompanyName("Synthetic Test Company");
        settings.setCountry("TN");
        settings.setFiscalCountry("TN");
        companySettingsRepository.saveAndFlush(settings);
    }

    @AfterEach
    void cleanup() {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            createdProduitIds.forEach(jpaProductUnitPriceRepository::deleteAllByProductId);
            createdProduitIds.forEach(jpaProductRepository::deleteById);
            createdCategorieIds.forEach(jpaCategoryRepository::deleteById);
            createdLocationIds.forEach(jpaStockLocationRepository::deleteById);
        });
        createdProduitIds.clear();
        createdCategorieIds.clear();
        createdLocationIds.clear();
    }

    @Test
    void createAndDeleteShouldHideInactiveProductFromReadsAndLists() {
        String catId = createCategorie("CAT-CRUD-1");
        CreateProduitRequest request = buildRequest("SKU-CRUD-A", "Produit A", catId, "10", "15");

        ProduitResponse created = produitService.createProduit(request, "user-test-1");
        createdProduitIds.add(created.getId());

        ProduitResponse fetched = produitService.getProduit(created.getId());
        assertEquals("SKU-CRUD-A", fetched.getSku());

        produitService.deleteProduit(created.getId(), "user-test-1");
        assertThrows(NotFoundException.class, () -> produitService.getProduit(created.getId()));

        PagedResponse<ProduitListResponse> list = produitService.searchProduits("SKU-CRUD-A", 0, 50);
        assertTrue(list.getContent().stream().noneMatch(p -> p.getId().equals(created.getId())));
    }

    @Test
    void updateShouldRejectDuplicateSku() {
        String catId = createCategorie("CAT-CRUD-2");

        ProduitResponse first = produitService.createProduit(
                buildRequest("SKU-CRUD-B1", "Produit B1", catId, "8", "12"),
                "user-test-2"
        );
        ProduitResponse second = produitService.createProduit(
                buildRequest("SKU-CRUD-B2", "Produit B2", catId, "9", "13"),
                "user-test-2"
        );
        createdProduitIds.add(first.getId());
        createdProduitIds.add(second.getId());

        CreateProduitRequest duplicateSkuUpdate = buildRequest("SKU-CRUD-B1", "Produit B2 update", catId, "9", "14");
        assertThrows(
                ConflictException.class,
                () -> updateProduct(second.getId(), duplicateSkuUpdate, "user-test-2")
        );
    }

    @Test
    void updateShouldApplyCategoriePricingStockAndFournisseurs() {
        String catA = createCategorie("CAT-CRUD-3A");
        String catB = createCategorie("CAT-CRUD-3B");
        ensureLocation("WAREHOUSE_A");

        ProduitResponse created = produitService.createProduit(
                buildRequest("SKU-CRUD-C", "Produit C", catA, "10", "16"),
                "user-test-3"
        );
        createdProduitIds.add(created.getId());

        CreateProduitRequest update = buildRequest("SKU-CRUD-C", "Produit C Updated", catB, "11", "20");
        update.setStock(Map.of(
                "l", AdjustStockRequest.builder()
                        .unite("l")
                        .quantiteDelta(new BigDecimal("90"))
                        .quantiteMin(new BigDecimal("10"))
                        .quantiteMax(new BigDecimal("120"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));

        ProduitResponse updated = updateProduct(created.getId(), update, "user-test-3");
        updated = produitService.adjustStock(created.getId(), update.getStock().get("l"), "user-test-3", null);

        assertEquals("Produit C Updated", updated.getNom());
        assertEquals(catB, updated.getCategorie());
        assertEquals("20000", updated.getPricing().getSaleReferenceTtc().amountMinor());
        assertTrue(updated.getStock().containsKey("l"));
    }

    @Test
    void updateProduitShouldMergeStockUnitsAndKeepUntouchedOnes() {
        String catId = createCategorie("CAT-CRUD-4");
        ensureLocation("A1");
        ensureLocation("A2");
        ensureLocation("B1");
        CreateProduitRequest create = buildRequest("SKU-CRUD-D", "Produit D", catId, "10", "16");
        create.setStock(Map.of(
                "l", AdjustStockRequest.builder()
                        .unite("l")
                        .quantiteDelta(new BigDecimal("50"))
                        .quantiteMin(new BigDecimal("10"))
                        .quantiteMax(new BigDecimal("100"))
                        .localisation("A1")
                        .notes("L-note")
                        .build(),
                "kg", AdjustStockRequest.builder()
                        .unite("kg")
                        .quantiteDelta(new BigDecimal("20"))
                        .quantiteMin(new BigDecimal("5"))
                        .quantiteMax(new BigDecimal("40"))
                        .localisation("B1")
                        .notes("KG-note")
                        .build()
        ));
        ProduitResponse created = produitService.createProduit(create, "user-test-4");
        createdProduitIds.add(created.getId());

        CreateProduitRequest update = buildRequest("SKU-CRUD-D", "Produit D", catId, "10", "16");
        update.setStock(Map.of(
                "l", AdjustStockRequest.builder()
                        .unite("l")
                        .quantiteDelta(new BigDecimal("20"))
                        .quantiteMin(new BigDecimal("12"))
                        .quantiteMax(new BigDecimal("110"))
                        .localisation("A2")
                        .build()
        ));

        updateProduct(created.getId(), update, "user-test-4");
        ProduitResponse updated = produitService.adjustStock(created.getId(), update.getStock().get("l"), "user-test-4", null);

        assertTrue(updated.getStock().containsKey("l"));
        assertTrue(updated.getStock().containsKey("kg"));
        assertEquals(0, updated.getStock().get("l").getQuantiteActuelle().compareTo(new BigDecimal("70")));
        assertEquals(0, updated.getStock().get("kg").getQuantiteActuelle().compareTo(new BigDecimal("20")));
        assertEquals("B1", updated.getStock().get("kg").getLocalisation());
    }

    @Test
    void getProduitAfterStockAdjustmentShouldReadStockBalanceLocationOutsideWriteTransaction() {
        String catId = createCategorie("CAT-CRUD-STOCK-READ");
        ensureLocation("MAGASIN");

        ProduitResponse created = produitService.createProduit(
                buildRequest("SKU-CRUD-STOCK-READ", "Produit stock read", catId, "10", "16"),
                "user-test-stock-read"
        );
        createdProduitIds.add(created.getId());

        produitService.adjustStock(
                created.getId(),
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("7"))
                        .localisation("MAGASIN")
                        .operationType("IN")
                        .build(),
                "user-test-stock-read",
                null
        );

        ProduitResponse fetched = produitService.getProduit(created.getId());

        assertNotNull(fetched.getStock());
        assertTrue(fetched.getStock().containsKey("piece"));
        assertEquals(0, fetched.getStock().get("piece").getQuantiteActuelle().compareTo(new BigDecimal("7")));
    }

    @Test
    void stockMovementHistoryShouldReadLocationOutsideWriteTransaction() {
        String catId = createCategorie("CAT-CRUD-MOVEMENT-READ");
        ensureLocation("MAGASIN");

        ProduitResponse created = produitService.createProduit(
                buildRequest("SKU-CRUD-MOVEMENT-READ", "Produit movement read", catId, "10", "16"),
                "user-test-movement-read"
        );
        createdProduitIds.add(created.getId());

        produitService.adjustStock(
                created.getId(),
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("7"))
                        .localisation("MAGASIN")
                        .operationType("IN")
                        .build(),
                "user-test-movement-read",
                null
        );

        Page<StockMovementCommand> movements = produitService.getMovementsByProduit(
                created.getId(),
                PageRequest.of(0, 10),
                null,
                null,
                null
        );

        assertFalse(movements.getContent().isEmpty());
        assertEquals("MAGASIN", movements.getContent().get(0).getLocalisationSource());
    }

    @Test
    void updateProduitWithPartialPricingShouldKeepMissingExistingValues() {
        String catId = createCategorie("CAT-CRUD-5");
        ProduitResponse created = produitService.createProduit(
                buildRequest("SKU-CRUD-E", "Produit E", catId, "10", "16"),
                "user-test-5"
        );
        createdProduitIds.add(created.getId());

        CreateProduitRequest partialPricingUpdate = buildRequest("SKU-CRUD-E", "Produit E", catId, "10", "16");
        partialPricingUpdate.setPricingInfo(PricingInfoRequest.builder()
                .prixVente(new BigDecimal("18"))
                .devise("TND")
                .build());

        ProduitResponse updated = updateProduct(created.getId(), partialPricingUpdate, "user-test-5");

        assertEquals("10000", updated.getPricing().getPurchaseReferenceHt().amountMinor());
        assertEquals("18000", updated.getPricing().getSaleReferenceTtc().amountMinor());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void httpCreateReadAndUnrelatedUpdateShouldPreserveAbsentSalePrice() throws Exception {
        String categoryId = createCategorie("CAT-CRUD-NULL-PRICE");
        when(currentUserProvider.getCurrentUserId()).thenReturn("pricing-http-user");

        ObjectNode createPayload = objectMapper.valueToTree(buildHttpPricingRequest(
                "SKU-HTTP-NULL-PRICE", "Produit sans prix", categoryId, null));
        ((ObjectNode) createPayload.path("prix")).remove("prixVente");
        MvcResult createResult = mockMvc.perform(post("/api/produits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createPayload)))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode createdBody = objectMapper.readTree(createResult.getResponse().getContentAsString());
        String productId = createdBody.path("id").asText();
        createdProduitIds.add(productId);

        assertTrue(createdBody.path("pricing").path("saleReferenceTtc").isMissingNode()
                || createdBody.path("pricing").path("saleReferenceTtc").isNull());
        assertNull(jpaProductRepository.findById(productId).orElseThrow().getPrixVente());
        assertNull(jpaProductRepository.findById(productId).orElseThrow().getPrixVenteMinor());

        MvcResult readResult = mockMvc.perform(get("/api/produits/{id}", productId))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode readBody = objectMapper.readTree(readResult.getResponse().getContentAsString());
        assertTrue(readBody.path("pricing").path("saleReferenceTtc").isMissingNode()
                || readBody.path("pricing").path("saleReferenceTtc").isNull());
        assertNull(produitService.searchProduits("SKU-HTTP-NULL-PRICE", 0, 10).getContent().get(0).getPrixVente());

        MvcResult updateResult = mockMvc.perform(put("/api/produits/{id}", productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(buildHttpPricingRequest(
                                "SKU-HTTP-NULL-PRICE", "Nom modifie", categoryId, null))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode updatedBody = objectMapper.readTree(updateResult.getResponse().getContentAsString());

        assertTrue(updatedBody.path("pricing").path("saleReferenceTtc").isMissingNode()
                || updatedBody.path("pricing").path("saleReferenceTtc").isNull());
        assertNull(jpaProductRepository.findById(productId).orElseThrow().getPrixVente());
        assertNull(jpaProductRepository.findById(productId).orElseThrow().getPrixVenteMinor());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void httpPricingUpdatesShouldPreserveZeroPositiveAndExplicitNonBasePrice() throws Exception {
        String categoryId = createCategorie("CAT-CRUD-PRICE-VALUES");
        when(currentUserProvider.getCurrentUserId()).thenReturn("pricing-http-user");

        MvcResult createResult = mockMvc.perform(post("/api/produits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(buildHttpPricingRequest(
                                "SKU-HTTP-PRICE-VALUES", "Produit prix", categoryId, BigDecimal.ZERO))))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode createdBody = objectMapper.readTree(createResult.getResponse().getContentAsString());
        String productId = createdBody.path("id").asText();
        createdProduitIds.add(productId);

        assertEquals(0L, jpaProductRepository.findById(productId).orElseThrow().getPrixVenteMinor());
        assertEquals("0", createdBody.path("pricing").path("saleReferenceTtc").path("amountMinor").asText());

        setSalePriceV2(productId, 10_000L);

        ProductUnitPriceJpa cartonPrice = new ProductUnitPriceJpa();
        cartonPrice.setId(UUID.randomUUID().toString());
        cartonPrice.setProductId(productId);
        cartonPrice.setUnitCode("carton");
        cartonPrice.setPriceKind("SALE");
        cartonPrice.setAmountMinor(25000L);
        cartonPrice.setCurrencyCode("TND");
        cartonPrice.setCurrencyScale(3);
        cartonPrice.setPriceBasis("TTC");
        cartonPrice.setScalePolicyVersion("money-scale-v1");
        jpaProductUnitPriceRepository.saveAndFlush(cartonPrice);

        MvcResult preserveResult = mockMvc.perform(put("/api/produits/{id}", productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(buildHttpPricingRequest(
                                "SKU-HTTP-PRICE-VALUES", "Nom modifie", categoryId, null))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode preservedBody = objectMapper.readTree(preserveResult.getResponse().getContentAsString());
        ProductJpa preserved = jpaProductRepository.findById(productId).orElseThrow();
        assertEquals(10000L, preserved.getPrixVenteMinor());
        assertEquals("10000", preservedBody.path("pricing").path("saleReferenceTtc").path("amountMinor").asText());
        ProductUnitPriceJpa preservedCartonPrice = unitPrice(productId, "carton", "SALE");
        assertEquals(25000L, preservedCartonPrice.getAmountMinor());

        setSalePriceV2(productId, 0L);
        assertEquals(0L, jpaProductRepository.findById(productId).orElseThrow().getPrixVenteMinor());

        mockMvc.perform(put("/api/produits/{id}", productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(buildHttpPricingRequest(
                                "SKU-HTTP-PRICE-VALUES", "Nom modifie encore", categoryId, null))))
                .andExpect(status().isOk());
        assertEquals(0L, jpaProductRepository.findById(productId).orElseThrow().getPrixVenteMinor());
    }

    @Test
    void createProduitShouldRejectCompositeUnitsWhenStockUnitIsNotPiece() {
        String catId = createCategorie("CAT-CRUD-UNIT-KG");
        ensureLocation("WAREHOUSE_A");

        CreateProduitRequest request = buildRequest("SKU-CRUD-UNIT-KG", "Produit Unite KG", catId, "10", "16");
        request.setStock(Map.of(
                "kg", AdjustStockRequest.builder()
                        .unite("kg")
                        .quantiteDelta(new BigDecimal("20"))
                        .quantiteMin(new BigDecimal("2"))
                        .quantiteMax(new BigDecimal("60"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));
        request.setAttributs(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(Map.of(
                                "fromUnit", "carton",
                                "toUnit", "piece",
                                "factor", 24
                        ))
                )
        ));

        assertThrows(IllegalArgumentException.class, () -> produitService.createProduit(request, "user-test-unit"));
    }

    @Test
    void adjustStockShouldRejectStockWhenCurrentExceedsMax() {
        String catId = createCategorie("CAT-CRUD-STOCK-MAX");
        ensureLocation("WAREHOUSE_A");

        CreateProduitRequest request = buildRequest("SKU-CRUD-STOCK-MAX", "Produit Stock Max", catId, "10", "16");
        request.setStock(Map.of(
                "piece", AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("150"))
                        .quantiteMin(new BigDecimal("10"))
                        .quantiteMax(new BigDecimal("100"))
                        .localisation("WAREHOUSE_A")
                .build()
        ));

        ProduitResponse created = produitService.createProduit(request, "user-test-stock");
        createdProduitIds.add(created.getId());

        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> produitService.adjustStock(created.getId(), request.getStock().get("piece"), "user-test-stock", null)
        );

        assertTrue(exception.getMessage().contains("Quantite actuelle doit etre <= quantite max"));
    }
    @Test
    void createProduitShouldPersistUnitSystemAttributes() {
        String catId = createCategorie("CAT-CRUD-UNIT-PIECE");
        ensureLocation("WAREHOUSE_A");

        CreateProduitRequest request = buildRequest("SKU-CRUD-UNIT-OK", "Produit Unite OK", catId, "10", "16");
        request.setStock(Map.of(
                "piece", AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("120"))
                        .quantiteMin(new BigDecimal("10"))
                        .quantiteMax(new BigDecimal("200"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));
        request.setAttributs(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                                Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
                        )
                )
        ));

        ProduitResponse created = produitService.createProduit(request, "user-test-unit");
        createdProduitIds.add(created.getId());

        assertNotNull(created.getAttributs());
        assertTrue(created.getAttributs().containsKey("unitSystem"));
    }

    @Test
    void createProduitShouldAcceptIndependentUnitPricingForCarton() {
        String catId = createCategorie("CAT-CRUD-UNIT-PRICE-CARTON");
        ensureLocation("WAREHOUSE_A");

        CreateProduitRequest request = buildRequest("SKU-CRUD-PRICE-CARTON", "Produit Prix Carton", catId, "10", "1");
        request.setStock(Map.of(
                "piece", AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("200"))
                        .quantiteMin(new BigDecimal("5"))
                        .quantiteMax(new BigDecimal("500"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));
        request.setAttributs(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                                Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
                        )
                ),
                "unitPricing", Map.of(
                        "vente", Map.of("carton", "25")
                )
        ));

        ProduitResponse created = produitService.createProduit(request, "user-test-unit-pricing");
        createdProduitIds.add(created.getId());

        assertNotNull(created.getAttributs());
        assertEquals(25000L, unitPrice(created.getId(), "carton", "SALE").getAmountMinor());
    }

    @Test
    void createProduitShouldAcceptIndependentUnitPricingForPalette() {
        String catId = createCategorie("CAT-CRUD-UNIT-PRICE-PALETTE");
        ensureLocation("WAREHOUSE_A");

        CreateProduitRequest request = buildRequest("SKU-CRUD-PRICE-PALETTE", "Produit Prix Palette", catId, "10", "1");
        request.setStock(Map.of(
                "piece", AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("400"))
                        .quantiteMin(new BigDecimal("5"))
                        .quantiteMax(new BigDecimal("800"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));
        request.setAttributs(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                                Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
                        )
                ),
                "unitPricing", Map.of(
                        "vente", Map.of(
                                "carton", "20",
                                "palette", "1050"
                        )
                )
        ));

        ProduitResponse created = produitService.createProduit(request, "user-test-unit-pricing");
        createdProduitIds.add(created.getId());

        assertNotNull(created.getAttributs());
        assertEquals(20000L, unitPrice(created.getId(), "carton", "SALE").getAmountMinor());
        assertEquals(1050000L, unitPrice(created.getId(), "palette", "SALE").getAmountMinor());
    }

    @Test
    void createProduitShouldAcceptUnitPricingWhenCompositePricesAreCoherent() {
        String catId = createCategorie("CAT-CRUD-UNIT-PRICE-OK");
        ensureLocation("WAREHOUSE_A");

        CreateProduitRequest request = buildRequest("SKU-CRUD-PRICE-OK", "Produit Prix OK", catId, "10", "1");
        request.setStock(Map.of(
                "piece", AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("400"))
                        .quantiteMin(new BigDecimal("5"))
                        .quantiteMax(new BigDecimal("800"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));
        request.setAttributs(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                                Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
                        )
                ),
                "unitPricing", Map.of(
                        "vente", Map.of(
                                "carton", "20",
                                "palette", "950"
                        )
                )
        ));

        ProduitResponse created = produitService.createProduit(request, "user-test-unit-pricing");
        createdProduitIds.add(created.getId());

        assertNotNull(created.getAttributs());
        assertEquals(20000L, unitPrice(created.getId(), "carton", "SALE").getAmountMinor());
        assertEquals(950000L, unitPrice(created.getId(), "palette", "SALE").getAmountMinor());
    }
    @Test
    void createProduitShouldRejectDecimalFactorAndStoreNothing() {
        String catId = createCategorie("CAT-CRUD-UNIT-DECIMAL");
        ensureLocation("WAREHOUSE_A");

        CreateProduitRequest request = buildRequest("SKU-CRUD-UNIT-DECIMAL", "Produit Decimal", catId, "10", "16");
        request.setStock(Map.of(
                "piece", AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("120"))
                        .quantiteMin(new BigDecimal("10"))
                        .quantiteMax(new BigDecimal("200"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));
        request.setAttributs(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(Map.of(
                                "fromUnit", "carton",
                                "toUnit", "piece",
                                "factor", 24.5
                        ))
                )
        ));

        assertThrows(IllegalArgumentException.class, () -> produitService.createProduit(request, "user-test-unit-decimal"));
        assertTrue(jpaProductRepository.findBySku("SKU-CRUD-UNIT-DECIMAL").isEmpty());
    }

    @Test
    void createProduitShouldRejectCycleAndStoreNothing() {
        String catId = createCategorie("CAT-CRUD-UNIT-CYCLE");
        ensureLocation("WAREHOUSE_A");

        CreateProduitRequest request = buildRequest("SKU-CRUD-UNIT-CYCLE", "Produit Cycle", catId, "10", "16");
        request.setStock(Map.of(
                "piece", AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("120"))
                        .quantiteMin(new BigDecimal("10"))
                        .quantiteMax(new BigDecimal("200"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));
        request.setAttributs(Map.of(
                "unitSystem", Map.of(
                        "baseUnit", "piece",
                        "rules", List.of(
                                Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                                Map.of("fromUnit", "piece", "toUnit", "carton", "factor", 1)
                        )
                )
        ));

        assertThrows(IllegalArgumentException.class, () -> produitService.createProduit(request, "user-test-unit-cycle"));
        assertTrue(jpaProductRepository.findBySku("SKU-CRUD-UNIT-CYCLE").isEmpty());
    }

    @Test
    void updateUnitHierarchyShouldRejectDecimalFactor() {
        String catId = createCategorie("CAT-CRUD-UNIT-P1-DECIMAL");
        ProduitResponse created = produitService.createProduit(
                buildRequest("SKU-CRUD-UNIT-P1-DEC", "Produit P1 Decimal", catId, "10", "16"),
                "user-test-p1"
        );
        createdProduitIds.add(created.getId());

        UpdateProductUnitHierarchyRequest hierarchyRequest = UpdateProductUnitHierarchyRequest.builder()
                .baseUnit("piece")
                .rules(List.of(
                        UnitConversionRuleRequest.builder()
                                .fromUnit("carton")
                                .toUnit("piece")
                                .factor(new BigDecimal("24.5"))
                                .build()
                ))
                .build();

        assertThrows(IllegalArgumentException.class,
                () -> configureUnits(created.getId(), hierarchyRequest, "user-test-p1"));
    }

    @Test
    void updateUnitHierarchyShouldRejectCycle() {
        String catId = createCategorie("CAT-CRUD-UNIT-P1-CYCLE");
        ProduitResponse created = produitService.createProduit(
                buildRequest("SKU-CRUD-UNIT-P1-CYC", "Produit P1 Cycle", catId, "10", "16"),
                "user-test-p1"
        );
        createdProduitIds.add(created.getId());

        UpdateProductUnitHierarchyRequest hierarchyRequest = UpdateProductUnitHierarchyRequest.builder()
                .baseUnit("piece")
                .rules(List.of(
                        UnitConversionRuleRequest.builder()
                                .fromUnit("carton")
                                .toUnit("piece")
                                .factor(new BigDecimal("24"))
                                .build(),
                        UnitConversionRuleRequest.builder()
                                .fromUnit("piece")
                                .toUnit("carton")
                                .factor(new BigDecimal("1"))
                                .build()
                ))
                .build();

        assertThrows(IllegalArgumentException.class,
                () -> configureUnits(created.getId(), hierarchyRequest, "user-test-p1"));
    }

    @Test
    void updateUnitHierarchyShouldAcceptValidIntegerHierarchy() {
        String catId = createCategorie("CAT-CRUD-UNIT-P1-VALID");
        ProduitResponse created = produitService.createProduit(
                buildRequest("SKU-CRUD-UNIT-P1-OK", "Produit P1 OK", catId, "10", "16"),
                "user-test-p1"
        );
        createdProduitIds.add(created.getId());

        UpdateProductUnitHierarchyRequest hierarchyRequest = UpdateProductUnitHierarchyRequest.builder()
                .baseUnit("piece")
                .rules(List.of(
                        UnitConversionRuleRequest.builder()
                                .fromUnit("carton")
                                .toUnit("piece")
                                .factor(new BigDecimal("24"))
                                .build(),
                        UnitConversionRuleRequest.builder()
                                .fromUnit("palette")
                                .toUnit("carton")
                                .factor(new BigDecimal("40"))
                                .build()
                ))
                .build();

        assertDoesNotThrow(() -> configureUnits(created.getId(), hierarchyRequest, "user-test-p1"));
    }

    private ProduitResponse updateProduct(String id, CreateProduitRequest request, String userId) {
        PricingInfoRequest price = request.getPricingInfo();
        updateProductUseCase.execute(new UpdateProductCommand(new ProductId(id),
                new ProductIdentity(request.getSku(), request.getNom(), request.getDescription(),
                        request.getCategorieId(), request.getCodeBarres()),
                request.getAttributs(), request.getStock(), null, userId));
        if (price != null && (price.getPrixAchat() != null || price.getPrixVente() != null)) {
            Currency currency = new Currency(price.getDevise() == null ? "TND" : price.getDevise());
            PriceMutation<Money> purchase = price.getPrixAchat() == null
                    ? PriceMutation.keep()
                    : PriceMutation.set(new Money(price.getPrixAchat(), currency, PriceBasis.HT));
            PriceMutation<Money> sale = price.getPrixVente() == null
                    ? PriceMutation.keep()
                    : PriceMutation.set(new Money(price.getPrixVente(), currency, PriceBasis.TTC));
            moneyV2ProductPricingUseCase.execute(new MoneyV2ProductPricingCommand(
                    new ProductId(id), purchase, sale));
        }
        return produitService.getProduit(id);
    }

    private void setSalePriceV2(String productId, long amountMinor) throws Exception {
        var mutations = objectMapper.createObjectNode();
        mutations.set("saleReferenceTtc", objectMapper.valueToTree(new MoneyV2PriceMutationRequest(
                MoneyV2PriceMutationRequest.Operation.SET,
                new MoneyV2PriceDto(Long.toString(amountMinor), "TND", 3, "TTC", "money-scale-v1"))));
        MoneyV2PricingRequest request = new MoneyV2PricingRequest(null, null, mutations);
        mockMvc.perform(put("/api/produits/{productId}/pricing-v2", productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());
    }

    private void configureUnits(String id, UpdateProductUnitHierarchyRequest request, String userId) {
        List<PackagingRelation> relations = request.getRules() == null ? List.of() : request.getRules().stream()
                .filter(java.util.Objects::nonNull)
                .map(rule -> new PackagingRelation(new Unit(rule.getFromUnit()), new Unit(rule.getToUnit()), rule.getFactor()))
                .toList();
        configureProductUnitsUseCase.execute(new ConfigureProductUnitsCommand(new ProductId(id), request.getBaseUnit(),
                relations, request.getSalePrices(), request.getPurchasePrices(), request.isQualifyLegacyPrices(), userId));
    }

    private String createCategorie(String prefix) {
        CategoryJpa categorie = new CategoryJpa();
        categorie.setId(UUID.randomUUID().toString());
        categorie.setName(prefix + "-" + UUID.randomUUID());
        categorie.setDescription("Categorie test");
        categorie.setActive(true);
        CategoryJpa saved = jpaCategoryRepository.save(categorie);
        createdCategorieIds.add(saved.getId());
        return saved.getId();
    }

    private void ensureLocation(String code) {
        if (jpaStockLocationRepository.findByCode(code).isPresent()) {
            return;
        }

        StockLocationJpa location = new StockLocationJpa();
        location.setId(UUID.randomUUID().toString());
        location.setCode(code);
        location.setLabel(code);
        location.setType(LocationType.CUSTOM);
        location.setKind(LocationKind.STORAGE_AREA);
        location.setActive(true);
        location.setCreatedAt(LocalDateTime.now());
        location.setUpdatedAt(LocalDateTime.now());
        StockLocationJpa saved = jpaStockLocationRepository.save(location);
        createdLocationIds.add(saved.getId());
    }

    private CreateProduitRequest buildRequest(
            String sku,
            String nom,
            String categorieId,
            String prixAchat,
            String prixVente
    ) {
        PricingInfoRequest pricingInfo = PricingInfoRequest.builder()
                .prixAchat(new BigDecimal(prixAchat))
                .prixVente(new BigDecimal(prixVente))
                .devise("TND")
                .tvaInclusePrixAchat(false)
                .build();

        return CreateProduitRequest.builder()
                .sku(sku)
                .nom(nom)
                .description("Produit test CRUD")
                .categorieId(categorieId)
                .taxCode("EXO_0")
                .pricingInfo(pricingInfo)
                .codeBarres("CB-" + UUID.randomUUID())
                .build();
    }

    private CreateProduitRequest buildHttpPricingRequest(
            String sku,
            String nom,
            String categorieId,
            BigDecimal prixVente
    ) {
        return CreateProduitRequest.builder()
                .sku(sku)
                .nom(nom)
                .description("Produit test pricing HTTP")
                .categorieId(categorieId)
                .taxCode("EXO_0")
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(new BigDecimal("5"))
                        .prixVente(prixVente)
                        .devise("TND")
                        .tvaApplicable(false)
                        .build())
                .build();
    }

    private ProductUnitPriceJpa unitPrice(String productId, String unitCode, String priceKind) {
        return jpaProductUnitPriceRepository.findAllByProductIdOrderByUnitCodeAscPriceKindAsc(productId).stream()
                .filter(row -> unitCode.equals(row.getUnitCode()) && priceKind.equals(row.getPriceKind()))
                .findFirst()
                .orElseThrow(() -> new AssertionError(
                        "Missing Money v2 unit price " + priceKind + " for " + unitCode));
    }
}



