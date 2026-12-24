package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import ch.sghaier.mystocky.stock.application.StockCommandUseCase;
import ch.sghaier.mystocky.dto.produit.LocationTreeResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationActiveResponse;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockTransferRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("jpa")
@Transactional
@WithMockUser(username = "admin", roles = {"ADMIN"})
@DisplayName("P0-P5 — Test d'Intégration du Cycle de Vie Complet d'un Emplacement")
class StockLocationLifecycleIntegrationTest {

    @MockBean
    private ReceivingLocationPort receivingLocationPort;

    @Autowired
    private StockLocationAdminService stockLocationAdminService;

    @Autowired
    private LocationTreeService locationTreeService;

    @Autowired
    private StockCommandUseCase stockCommandUseCase;

    @Autowired
    private JpaStockLocationRepository stockLocationRepository;

    @Autowired
    private JpaProductRepository productRepository;

    @Autowired
    private JpaStockBalanceRepository stockBalanceRepository;

    @Autowired
    private JpaStockMovementRepository stockMovementRepository;

    @Autowired
    private LocationFactory locationFactory;

    private StockLocationJpa rootStore;
    private ProductJpa testProduct;

    @BeforeEach
    void setUp() {
        stockMovementRepository.deleteAll();
        stockBalanceRepository.deleteAll();
        stockLocationRepository.deleteAll();
        productRepository.deleteAll();

        // 1. Initialiser le magasin racine (STORE)
        rootStore = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        rootStore = stockLocationRepository.saveAndFlush(rootStore);

        // 2. Initialiser un produit de test
        testProduct = new ProductJpa();
        testProduct.setId("PROD-TEST-1");
        testProduct.setSku("SKU-TEST-1");
        testProduct.setNom("Produit Test");
        testProduct.setBaseUnit("piece");
        testProduct.setPrixAchat(BigDecimal.valueOf(10.0));
        testProduct.setPrixVente(BigDecimal.valueOf(15.0));
        testProduct.setActif(true);
        testProduct.setDateCreation(LocalDateTime.now());
        testProduct = productRepository.saveAndFlush(testProduct);
    }

    @Test
    @DisplayName("Cycle complet : Création Rayon A -> Visibilité -> Entrée Stock -> Blocage Archivage -> Disparition après archivage propre")
    void testCompleteLocationLifecycle() {
        // --- 1. CRÉATION D'UN SOUS-EMPLACEMENT RAYON A ---
        StockLocationActiveResponse createdRayon = stockLocationAdminService.createLocationFromCommand(
                "Rayon A", "STORAGE_AREA", "MAGASIN", "user-admin"
        );

        assertNotNull(createdRayon);
        assertEquals("MAGASIN_RAYON_A", createdRayon.getCode());
        assertEquals("Rayon A", createdRayon.getLabel());
        assertTrue(createdRayon.isActive());

        // Vérifier la persistance dans stock_locations
        Optional<StockLocationJpa> persistedOpt = stockLocationRepository.findByCode("MAGASIN_RAYON_A");
        assertTrue(persistedOpt.isPresent());
        StockLocationJpa persisted = persistedOpt.get();
        assertEquals("MAGASIN", persisted.getParent().getCode());
        assertEquals(LocationKind.STORAGE_AREA, persisted.getKind());
        assertTrue(persisted.getActive());

        // --- 2. VÉRIFICATION VISIBILITÉ DANS /active ET /tree ---
        List<StockLocationActiveResponse> activeList = stockLocationAdminService.listActiveLocations();
        assertTrue(activeList.stream().anyMatch(l -> "MAGASIN_RAYON_A".equals(l.getCode())));

        List<LocationTreeResponse> tree = locationTreeService.getTree(null);
        assertEquals(1, tree.size());
        assertEquals("MAGASIN", tree.get(0).getCode());
        assertTrue(tree.get(0).getChildren().stream().anyMatch(c -> "MAGASIN_RAYON_A".equals(c.getCode())));

        // --- 3. MOUVEMENT DE STOCK SUR RAYON A (100 pièces) ---
        stockCommandUseCase.entry(new StockCommandUseCase.EntryCommand(
                testProduct.getId(), "MAGASIN_RAYON_A", 100.0, "piece",
                "Approvisionnement initial Rayon A", "REF-IN-1", null, null));

        // Vérifier que le solde est bien créé et projeté
        Optional<StockBalanceJpa> balanceOpt = stockBalanceRepository.findByProductIdAndLocationCodeAndUnit(
                testProduct.getId(), "MAGASIN_RAYON_A", "piece"
        );
        assertTrue(balanceOpt.isPresent());
        assertEquals(100.0, balanceOpt.get().getCurrentQuantity());

        // --- 4. TENTATIVE D'ARCHIVAGE AVEC STOCK ACTIF -> DOIT ÉCHOUER ---
        IllegalStateException exStock = assertThrows(IllegalStateException.class, () -> {
            stockLocationAdminService.archiveConfiguredLocation("MAGASIN_RAYON_A", "user-admin");
        });
        assertTrue(exStock.getMessage().contains("Impossible d'archiver un emplacement avec stock"));

        // L'emplacement reste actif
        persisted = stockLocationRepository.findByCode("MAGASIN_RAYON_A").orElseThrow();
        assertTrue(persisted.getActive());

        // --- 5. CRÉATION D'UN EMPLACEMENT VIERGE ET ARCHIVAGE PROPRE ---
        StockLocationActiveResponse createdVierge = stockLocationAdminService.createLocationFromCommand(
                "Zone Tampon", "STORAGE_AREA", "MAGASIN", "user-admin"
        );
        String codeVierge = createdVierge.getCode(); // MAGASIN_ZONE_TAMPON

        // Présent avant archivage
        assertTrue(stockLocationAdminService.listActiveLocations().stream().anyMatch(l -> codeVierge.equals(l.getCode())));
        assertTrue(locationTreeService.getTree(null).get(0).getChildren().stream().anyMatch(c -> codeVierge.equals(c.getCode())));

        // Archivage propre
        stockLocationAdminService.archiveConfiguredLocation(codeVierge, "user-admin");

        // Vérification en BDD : StockLocationJpa.active = false
        StockLocationJpa archivedEntity = stockLocationRepository.findByCode(codeVierge).orElseThrow();
        assertFalse(archivedEntity.getActive(), "StockLocationJpa.active doit être passé à FALSE");

        // Vérification /active : TOTALEMENT ABSENT
        List<StockLocationActiveResponse> activeAfterArchive = stockLocationAdminService.listActiveLocations();
        assertFalse(activeAfterArchive.stream().anyMatch(l -> codeVierge.equals(l.getCode())),
                "L'emplacement archivé ne doit plus apparaître dans /active");

        // Vérification /tree : TOTALEMENT ABSENT
        List<LocationTreeResponse> treeAfterArchive = locationTreeService.getTree(null);
        assertFalse(treeAfterArchive.get(0).getChildren().stream().anyMatch(c -> codeVierge.equals(c.getCode())),
                "L'emplacement archivé ne doit plus apparaître dans /tree");

        // Re-tentative d'archivage d'un emplacement déjà archivé -> DOIT ÉCHOUER
        IllegalStateException exAlready = assertThrows(IllegalStateException.class, () -> {
            stockLocationAdminService.archiveConfiguredLocation(codeVierge, "user-admin");
        });
        assertTrue(exAlready.getMessage().contains("déjà archivé"));
    }
}
