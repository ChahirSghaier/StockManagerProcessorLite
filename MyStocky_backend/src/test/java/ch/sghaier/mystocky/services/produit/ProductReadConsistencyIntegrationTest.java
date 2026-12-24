package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.*;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import java.time.LocalDateTime;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
public class ProductReadConsistencyIntegrationTest {

    @Autowired
    private ProduitService produitService;

    @Autowired
    private JpaProductRepository productRepository;

    @Autowired
    private JpaCategoryRepository categoryRepository;

    @Autowired
    private JpaCompanySettingsRepository companySettingsRepository;

    @Autowired
    private JpaStockBalanceRepository stockBalanceRepository;

    @Autowired
    private JpaStockLocationRepository stockLocationRepository;

    @Autowired
    private JpaStockMovementRepository stockMovementRepository;

    private String categoryId;

    @BeforeEach
    public void setup() {
        cleanup();
        companySettingsRepository.deleteAll();
        CompanySettingsJpa settings = new CompanySettingsJpa();
        settings.setId("test-fiscal-configuration");
        settings.setCompanyName("Synthetic Test Company");
        settings.setCountry("TN");
        settings.setFiscalCountry("TN");
        companySettingsRepository.saveAndFlush(settings);
        CategoryJpa cat = new CategoryJpa();
        cat.setId(UUID.randomUUID().toString());
        cat.setName("Electronique Test");
        cat.setActive(true);
        cat = categoryRepository.save(cat);
        categoryId = cat.getId();

        createLocation("RAYON_A", "Rayon A");
        createLocation("RAYON_B", "Rayon B");
    }

    private void createLocation(String code, String label) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(UUID.randomUUID().toString());
        loc.setCode(code);
        loc.setLabel(label);
        loc.setType(ch.sghaier.mystocky.domain.location.LocationType.RESERVE);
        loc.setActive(true);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        stockLocationRepository.save(loc);
    }

    @AfterEach
    public void cleanup() {
        stockMovementRepository.deleteAll();
        stockBalanceRepository.deleteAll();
        productRepository.deleteAll();
        categoryRepository.deleteAll();
        stockLocationRepository.deleteAll();
    }

    @Test
    public void testProductReadConsistencyAcrossAllEndpoints() {
        // 1. Create a product with initial stock (25 total: 15 in RAYON_A, 10 in RAYON_B)
        CreateProduitRequest request = CreateProduitRequest.builder()
                .sku("SKU-READ-CONSISTENCY-01")
                .nom("Ordinateur Portable Test")
                .categorieId(categoryId)
                .taxCode("TVA_19")
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(BigDecimal.valueOf(1000))
                        .prixVente(BigDecimal.valueOf(1500))
                        .tvaApplicable(true)
                        .tauxTva(BigDecimal.valueOf(19))
                        .devise("TND")
                        .build())
                .stock(Map.of(
                        "piece", AdjustStockRequest.builder()
                                .quantiteDelta(BigDecimal.valueOf(15))
                                .localisation("RAYON_A")
                                .operationType("INITIALIZATION")
                                .build()
                ))
                .build();

        ProduitResponse created = produitService.createProduit(request, "system-test");
        assertNotNull(created);
        assertNotNull(created.getId());

        // Add additional stock in a second location
        produitService.adjustStock(
                created.getId(),
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(BigDecimal.valueOf(10))
                        .localisation("RAYON_B")
                        .operationType("IN")
                        .build(),
                "system-test",
                UUID.randomUUID().toString()
        );

        String productId = created.getId();

        // 2. GET /produits/{id} (getProduit)
        ProduitResponse detail = produitService.getProduit(productId);
        assertEquals(25.0, detail.getStockTotal(), 0.001, "getProduit must return stockTotal = 25.0");
        assertNotNull(detail.getStock());
        assertTrue(detail.getStock().containsKey("piece"));
        StockInfoResponse stockInfo = detail.getStock().get("piece");
        assertEquals(25.0, stockInfo.getQuantiteActuelle().doubleValue(), 0.001);

        Map<String, BigDecimal> distribution = stockInfo.getQuantitesParLocalisation();
        assertNotNull(distribution, "quantitesParLocalisation must not be null");
        assertEquals(15.0, distribution.get("RAYON_A").doubleValue(), 0.001, "RAYON_A should have 15.0");
        assertEquals(10.0, distribution.get("RAYON_B").doubleValue(), 0.001, "RAYON_B should have 10.0");

        // 3. GET /produits (listProduits)
        PagedResponse<ProduitResponse> listAll = produitService.listProduits(0, 10, "nom", "ASC");
        assertEquals(1, listAll.getContent().size());
        assertEquals(25.0, listAll.getContent().get(0).getStockTotal(), 0.001, "listProduits must return stockTotal = 25.0");

        // 4. GET /produits/search?q=... (searchProduits)
        PagedResponse<ProduitListResponse> searchResults = produitService.searchProduits("Ordinateur", 0, 10);
        assertEquals(1, searchResults.getContent().size());
        assertEquals(25.0, searchResults.getContent().get(0).getStockTotal(), 0.001, "searchProduits must return stockTotal = 25.0");

        // 5. GET /categories/{id}/produits (listProduitsByCategorie)
        PagedResponse<ProduitListResponse> categoryResults = produitService.listProduitsByCategorie(categoryId, 0, 10);
        assertEquals(1, categoryResults.getContent().size());
        assertEquals(25.0, categoryResults.getContent().get(0).getStockTotal(), 0.001, "listProduitsByCategorie must return stockTotal = 25.0");
    }
}
