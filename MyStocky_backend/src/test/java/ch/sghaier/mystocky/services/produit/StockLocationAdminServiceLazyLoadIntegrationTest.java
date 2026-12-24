package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.dto.produit.ProduitListResponse;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationProductQuantityResponse;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest
class StockLocationAdminServiceLazyLoadIntegrationTest {

    @Autowired
    private StockLocationAdminService stockLocationAdminService;

    @Autowired
    private ProduitService produitService;

    @Autowired
    private JpaProductRepository jpaProductRepository;

    @Autowired
    private JpaCategoryRepository jpaCategoryRepository;

    @Autowired
    private JpaCompanySettingsRepository companySettingsRepository;

    @Autowired
    private JpaStockLocationRepository jpaStockLocationRepository;

    @Autowired
    private JpaStockBalanceRepository jpaStockBalanceRepository;

    private final List<String> createdProduitIds = new ArrayList<>();
    private final List<String> createdCategorieIds = new ArrayList<>();
    private final List<String> createdLocationIds = new ArrayList<>();
    private final List<Long> createdBalanceIds = new ArrayList<>();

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
        createdBalanceIds.forEach(jpaStockBalanceRepository::deleteById);
        createdProduitIds.forEach(jpaProductRepository::deleteById);
        createdCategorieIds.forEach(jpaCategoryRepository::deleteById);
        createdLocationIds.forEach(jpaStockLocationRepository::deleteById);
        createdBalanceIds.clear();
        createdProduitIds.clear();
        createdCategorieIds.clear();
        createdLocationIds.clear();
    }

    @Test
    void listLocationProductQuantitiesShouldLoadLazyRelationsInsideTransaction() {
        String catId = createCategorie("CAT-LAZY");
        ensureLocation("MAGASIN_LAZY");
        ProduitResponse created = produitService.createProduit(
                buildRequest("SKU-LAZY-1", "Produit lazy", catId, "10", "15"),
                "user-lazy"
        );
        createdProduitIds.add(created.getId());

        jpaProductRepository.findById(created.getId()).ifPresent(product -> {
            StockLocationJpa location = jpaStockLocationRepository.findByCode("MAGASIN_LAZY").orElseThrow();
            StockBalanceJpa balance = new StockBalanceJpa();
            balance.setProduct(product);
            balance.setLocation(location);
            balance.setBaseUnit("piece");
            balance.setCurrentQuantity(6.0);
            balance.setCreatedAt(LocalDateTime.now());
            balance.setUpdatedAt(LocalDateTime.now());
            createdBalanceIds.add(jpaStockBalanceRepository.save(balance).getId());
        });

        Page<StockLocationProductQuantityResponse> page = Assertions.assertDoesNotThrow(() ->
                stockLocationAdminService.listLocationProductQuantities(
                        "MAGASIN_LAZY", 0, 20, null, null, null, "quantite", "desc"
                ));

        assertEquals(1, page.getTotalElements());
        assertEquals("MAGASIN_LAZY", page.getContent().get(0).getLocationCode());
        assertEquals("SKU-LAZY-1", page.getContent().get(0).getSku());
        assertEquals(created.getId(), page.getContent().get(0).getProductId());
    }

    private String createCategorie(String prefix) {
        ch.sghaier.mystocky.domain.entity.CategoryJpa categorie = new ch.sghaier.mystocky.domain.entity.CategoryJpa();
        categorie.setId(UUID.randomUUID().toString());
        categorie.setName(prefix + "-" + UUID.randomUUID());
        categorie.setDescription("Categorie test");
        categorie.setActive(true);
        String id = jpaCategoryRepository.save(categorie).getId();
        createdCategorieIds.add(id);
        return id;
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
        createdLocationIds.add(jpaStockLocationRepository.save(location).getId());
    }

    private CreateProduitRequest buildRequest(String sku, String nom, String categorieId, String prixAchat, String prixVente) {
        PricingInfoRequest pricingInfo = PricingInfoRequest.builder()
                .prixAchat(new BigDecimal(prixAchat))
                .prixVente(new BigDecimal(prixVente))
                .devise("TND")
                .tvaInclusePrixAchat(false)
                .build();

        return CreateProduitRequest.builder()
                .sku(sku)
                .nom(nom)
                .description("Produit test lazy")
                .categorieId(categorieId)
                .taxCode("EXO_0")
                .pricingInfo(pricingInfo)
                .codeBarres("CB-" + UUID.randomUUID())
                .build();
    }
}
