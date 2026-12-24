package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.setup.SetupAdminRequest;
import ch.sghaier.mystocky.dto.setup.SetupCompanyRequest;
import ch.sghaier.mystocky.dto.setup.SetupLocationRequest;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
@DisplayName("E3-E — Étape Emplacements du setup (MAGASIN + rayons, wizard → domaine)")
class SetupLocationStepIntegrationTest {

    @Autowired
    private SetupBootstrapService setupBootstrapService;

    @Autowired
    private JpaStockLocationRepository stockLocationRepository;

    @Autowired
    private LocationFactory locationFactory;

    @Autowired
    private DefaultLocationResolver defaultLocationResolver;

    @BeforeEach
    void setUp() {
        stockLocationRepository.deleteAll();
    }

    private void runCompanyAndAdmin() {
        setupBootstrapService.executeCompanyStep(SetupCompanyRequest.builder()
                .companyName("Ma Boutique")
                .country("TN")
                .currency("TND")
                .language("fr")
                .build());
        setupBootstrapService.executeAdminStep(SetupAdminRequest.builder()
                .username("admin1")
                .password("secret123")
                .build());
    }

    private Map<String, StockLocationJpa> byCode() {
        return stockLocationRepository.findAll().stream()
                .collect(Collectors.toMap(StockLocationJpa::getCode, Function.identity()));
    }

    @Test
    @DisplayName("Sans rayons → racines système et emplacement de stock par défaut")
    void noAisles_createsDefaultStorageArea() {
        runCompanyAndAdmin();
        setupBootstrapService.executeLocationStep(
                SetupLocationRequest.builder().locationType("MAGASIN").build());

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(3, byCode.size());
        assertEquals(LocationType.STORE, byCode.get("MAGASIN").getType());
        assertEquals(LocationType.HOME, byCode.get("DOMICILE").getType());

        StockLocationJpa storageArea = byCode.get("MAGASIN_RESERVE");
        assertEquals(LocationKind.STORAGE_AREA, storageArea.getKind());
        assertEquals(LocationType.CUSTOM, storageArea.getType());
        assertEquals("MAGASIN", storageArea.getParent().getCode());
        assertEquals("MAGASIN_RESERVE", defaultLocationResolver.getDefaultLocationCode());
    }

    @Test
    @DisplayName("2 rayons → enfants DEPARTMENT de MAGASIN, DOMICILE hors arbre")
    void aisles_createdAsChildrenOfMagasin() {
        runCompanyAndAdmin();
        setupBootstrapService.executeLocationStep(SetupLocationRequest.builder()
                .locationType("MAGASIN")
                .aisles(List.of("Rayon Epicerie", "Rayon Boissons"))
                .build());

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(5, byCode.size(), "MAGASIN + DOMICILE + 2 rayons + emplacement de stock par défaut");

        StockLocationJpa epicerie = byCode.get("MAGASIN_RAYON_EPICERIE");
        assertEquals(LocationKind.DEPARTMENT, epicerie.getKind());
        assertEquals(LocationType.CUSTOM, epicerie.getType());
        assertEquals("MAGASIN", epicerie.getParent().getCode(), "Rayon enfant de MAGASIN");

        StockLocationJpa boissons = byCode.get("MAGASIN_RAYON_BOISSONS");
        assertEquals(LocationKind.DEPARTMENT, boissons.getKind());
        assertEquals("MAGASIN", boissons.getParent().getCode());

        assertNull(byCode.get("DOMICILE").getParent(), "DOMICILE toujours hors arbre");
    }

    @Test
    @DisplayName("Duplicats internes et blanks filtrés → 1 rayon seulement")
    void duplicateAisles_deduplicated() {
        runCompanyAndAdmin();
        setupBootstrapService.executeLocationStep(SetupLocationRequest.builder()
                .locationType("MAGASIN")
                .aisles(List.of("Rayon Epicerie", "Rayon Epicerie", "  "))
                .build());

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(4, byCode.size(), "MAGASIN + DOMICILE + 1 rayon + emplacement de stock par défaut");
    }

    @Test
    @DisplayName("storeName → label MAGASIN mis à jour (nom d'affichage)")
    void storeName_updatesMagasinLabel() {
        runCompanyAndAdmin();
        setupBootstrapService.executeLocationStep(SetupLocationRequest.builder()
                .locationType("MAGASIN")
                .storeName("Ma Boutique Centre")
                .build());

        assertEquals("Ma Boutique Centre", byCode().get("MAGASIN").getLabel());
    }

    @Test
    @DisplayName("Idempotence : les rayons existants ne sont jamais dupliqués")
    void existingAisles_neverDuplicated() {
        StockLocationJpa magasin = stockLocationRepository.save(
                locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN"));
        stockLocationRepository.save(
                locationFactory.createChild(magasin, "Rayon Epicerie", LocationKind.DEPARTMENT));

        runCompanyAndAdmin();
        setupBootstrapService.executeLocationStep(SetupLocationRequest.builder()
                .locationType("MAGASIN")
                .aisles(List.of("Rayon Epicerie", "Rayon Boissons"))
                .build());

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(5, byCode.size(), "MAGASIN + DOMICILE + EPICERIE (1 instance) + BOISSONS + stockage par défaut");
        assertEquals(LocationKind.DEPARTMENT, byCode.get("MAGASIN_RAYON_EPICERIE").getKind());
        assertEquals("MAGASIN", byCode.get("MAGASIN_RAYON_BOISSONS").getParent().getCode());
    }

    @Test
    @DisplayName("Double exécution du step → aucune duplication (step déjà avancé)")
    void doubleExecution_noDuplication() {
        runCompanyAndAdmin();
        setupBootstrapService.executeLocationStep(SetupLocationRequest.builder()
                .locationType("MAGASIN")
                .aisles(List.of("Rayon A"))
                .build());
        long before = stockLocationRepository.count();

        setupBootstrapService.executeLocationStep(SetupLocationRequest.builder()
                .locationType("MAGASIN")
                .aisles(List.of("Rayon A", "Rayon B"))
                .build());

        assertEquals(before, stockLocationRepository.count(), "second appel ignoré (step déjà avancé)");
    }
}
