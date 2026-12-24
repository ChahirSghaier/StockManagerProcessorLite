package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.services.stock.LocationHierarchyPolicy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
@DisplayName("E2 — Convergence de l'initialisation canonique (MAGASIN + DOMICILE)")
class SetupInitializationConvergenceTest {

    @Autowired
    private SetupBootstrapService setupBootstrapService;

    @Autowired
    private JpaStockLocationRepository stockLocationRepository;

    @Autowired
    private LocationFactory locationFactory;

    @Autowired
    private LocationHierarchyPolicy locationHierarchyPolicy;

    @BeforeEach
    void setUp() {
        stockLocationRepository.deleteAll();
    }

    // ── Helpers ──────────────────────────────────────────────────

    private Map<String, StockLocationJpa> byCode() {
        return stockLocationRepository.findAll().stream()
                .collect(Collectors.toMap(StockLocationJpa::getCode, Function.identity()));
    }

    private StockLocationJpa saveChild(StockLocationJpa parent, String label, LocationKind kind) {
        return stockLocationRepository.save(locationFactory.createChild(parent, label, kind));
    }

    private StockLocationJpa raw(String code, LocationType type, LocationKind kind,
                                 boolean active, StockLocationJpa parent) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(UUID.randomUUID().toString());
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(type);
        loc.setKind(kind);
        loc.setActive(active);
        loc.setParent(parent);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        return loc;
    }

    private void assertRoot(StockLocationJpa loc, LocationType type, String label) {
        assertEquals(type, loc.getType(), "type " + loc.getCode());
        assertEquals(LocationKind.ROOT, loc.getKind(), "kind " + loc.getCode());
        assertTrue(Boolean.TRUE.equals(loc.getActive()), "active " + loc.getCode());
        assertNull(loc.getParent(), "parent " + loc.getCode());
        assertEquals(label, loc.getLabel(), "label " + loc.getCode());
    }

    // ── Matrice E2 ───────────────────────────────────────────────

    @Test
    @DisplayName("DB totalement vide → MAGASIN + DOMICILE canoniques")
    void emptyDb_createsCanonicalRoots() {
        setupBootstrapService.ensureDefaultLocations();

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(2, byCode.size());

        assertRoot(byCode.get("MAGASIN"), LocationType.STORE, "Magasin");
        assertRoot(byCode.get("DOMICILE"), LocationType.HOME, "Domicile");
    }

    @Test
    @DisplayName("ensureDefaultLocations ×3 → exactement 2 roots système (f(f(S)) = f(S))")
    void repeatedCalls_convergeToSameState() {
        setupBootstrapService.ensureDefaultLocations();
        setupBootstrapService.ensureDefaultLocations();
        setupBootstrapService.ensureDefaultLocations();

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(2, byCode.size(), "aucun doublon après restarts");
        assertRoot(byCode.get("MAGASIN"), LocationType.STORE, "Magasin");
        assertRoot(byCode.get("DOMICILE"), LocationType.HOME, "Domicile");
    }

    @Test
    @DisplayName("MAGASIN déjà présent et conforme → pas de duplication, état intact")
    void existingConformStore_noDuplication() {
        stockLocationRepository.save(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN"));

        setupBootstrapService.ensureDefaultLocations();

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(2, byCode.size());
        assertRoot(byCode.get("MAGASIN"), LocationType.STORE, "Magasin");
    }

    @Test
    @DisplayName("MAGASIN legacy mal typé (CUSTOM/DEPARTMENT/inactif/avec parent) → normalisé STORE/ROOT sans parent")
    void legacyMagasin_normalizedToStoreRoot() {
        StockLocationJpa rogueParent = stockLocationRepository.save(
                raw("ENTREPOT_OLD", LocationType.CUSTOM, LocationKind.ROOT, true, null));
        stockLocationRepository.save(raw("MAGASIN", LocationType.CUSTOM, LocationKind.DEPARTMENT,
                false, rogueParent));

        setupBootstrapService.ensureDefaultLocations();

        Map<String, StockLocationJpa> byCode = byCode();
        assertRoot(byCode.get("MAGASIN"), LocationType.STORE, "Magasin");
        assertEquals("Magasin", byCode.get("MAGASIN").getLabel());
        assertRoot(byCode.get("DOMICILE"), LocationType.HOME, "Domicile");
        assertEquals(3, byCode.size(), "le legacy parasite reste en base (hors périmètre ensureDefaultLocations)");
    }

    @Test
    @DisplayName("DOMICILE legacy mal typé (RESERVE/inactif) → normalisé HOME/ROOT sans parent")
    void legacyDomicile_normalizedToHomeRoot() {
        stockLocationRepository.save(raw("DOMICILE", LocationType.RESERVE, LocationKind.ROOT, false, null));

        setupBootstrapService.ensureDefaultLocations();

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(2, byCode.size());
        assertRoot(byCode.get("DOMICILE"), LocationType.HOME, "Domicile");
    }

    @Test
    @DisplayName("Setup partiel (MAGASIN + RAYON) → convergence : DOMICILE créé, RAYON reste enfant de MAGASIN")
    void partialSetup_withRayon_converges() {
        StockLocationJpa magasin = stockLocationRepository.save(
                locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN"));
        saveChild(magasin, "Rayon A", LocationKind.DEPARTMENT);

        setupBootstrapService.ensureDefaultLocations();

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(3, byCode.size(), "MAGASIN + DOMICILE + RAYON");
        assertRoot(byCode.get("MAGASIN"), LocationType.STORE, "Magasin");
        assertRoot(byCode.get("DOMICILE"), LocationType.HOME, "Domicile");
        StockLocationJpa rayon = byCode.get("MAGASIN_RAYON_A");
        assertEquals(LocationKind.DEPARTMENT, rayon.getKind());
        assertEquals("MAGASIN", rayon.getParent().getCode(), "RAYON reste enfant de MAGASIN");
    }

    @Test
    @DisplayName("Structure complète (MAGASIN + 2 RAYONS + DOMICILE) ×2 → état identique, 2 roots")
    void fullStructure_repeated_converges() {
        StockLocationJpa magasin = stockLocationRepository.save(
                locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN"));
        saveChild(magasin, "Rayon A", LocationKind.DEPARTMENT);
        saveChild(magasin, "Rayon B", LocationKind.DEPARTMENT);
        stockLocationRepository.save(locationFactory.createSystemRoot(LocationType.HOME, "DOMICILE"));

        setupBootstrapService.ensureDefaultLocations();
        setupBootstrapService.ensureDefaultLocations();

        Map<String, StockLocationJpa> byCode = byCode();
        assertEquals(4, byCode.size(), "structure strictement conservée");
        long roots = byCode.values().stream().filter(l -> l.getParent() == null).count();
        assertEquals(2, roots, "exactement 2 roots système");
        assertEquals("MAGASIN", byCode.get("MAGASIN_RAYON_A").getParent().getCode());
        assertEquals("MAGASIN", byCode.get("MAGASIN_RAYON_B").getParent().getCode());
    }

    @Test
    @DisplayName("HOME (DOMICILE) avec parent → rejeté par la policy (root ne peut pas être enfant)")
    void homeWithParent_rejectedByPolicy() {
        StockLocationJpa magasin = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        StockLocationJpa domicile = locationFactory.createSystemRoot(LocationType.HOME, "DOMICILE");

        assertThrows(DomainException.class, () -> locationHierarchyPolicy.validateForCreate(domicile, magasin));
    }

    @Test
    @DisplayName("RAYON en root (DEPARTMENT sans parent) → rejeté par la policy")
    void rayonAsRoot_rejectedByPolicy() {
        StockLocationJpa magasin = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        StockLocationJpa rayon = locationFactory.createChild(magasin, "Rayon A", LocationKind.DEPARTMENT);

        assertThrows(DomainException.class, () -> locationHierarchyPolicy.validateForCreate(rayon, null));
    }

    @Test
    @DisplayName("HOME ne peut pas avoir d'enfants → rejeté par la policy")
    void homeChildren_rejectedByPolicy() {
        StockLocationJpa domicile = locationFactory.createSystemRoot(LocationType.HOME, "DOMICILE");
        StockLocationJpa pseudoRayon = raw("DOMICILE_RAYON", LocationType.CUSTOM,
                LocationKind.DEPARTMENT, true, domicile);

        assertThrows(DomainException.class, () -> locationHierarchyPolicy.validateForCreate(pseudoRayon, domicile));
    }

    @Test
    @DisplayName("Index unique : second MAGASIN → DataIntegrityViolation (anti-doublon DB)")
    void duplicateRootCode_blockedByUniqueIndex() {
        stockLocationRepository.saveAndFlush(locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN"));

        assertThrows(DataIntegrityViolationException.class,
                () -> stockLocationRepository.saveAndFlush(
                        locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN")));
    }

    @Test
    @DisplayName("État canonique vérifié par relecture (les 2 roots n'ont aucun doublon de code)")
    void canonicalState_singleInstancePerCode() {
        setupBootstrapService.ensureDefaultLocations();

        List<String> codes = byCode().values().stream().map(StockLocationJpa::getCode).toList();
        assertEquals(2, codes.size());
        assertTrue(codes.containsAll(List.of("MAGASIN", "DOMICILE")));
    }
}
