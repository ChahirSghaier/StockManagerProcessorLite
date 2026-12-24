package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.exception.DomainException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class LocationHierarchyPolicyTest {

    private LocationHierarchyPolicy policy;

    @BeforeEach
    void setUp() {
        policy = new LocationHierarchyPolicy();
    }

    // ── Helpers ──────────────────────────────────────────────────

    private StockLocationJpa loc(String code, LocationType type, LocationKind kind) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(UUID.randomUUID().toString());
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(type);
        loc.setKind(kind);
        loc.setActive(true);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        return loc;
    }

    private StockLocationJpa root(String code) {
        return loc(code, LocationType.STORE, LocationKind.ROOT);
    }

    private StockLocationJpa department(String code) {
        return loc(code, LocationType.CUSTOM, LocationKind.DEPARTMENT);
    }

    private StockLocationJpa storageArea(String code) {
        return loc(code, LocationType.CUSTOM, LocationKind.STORAGE_AREA);
    }

    // ── Policy description (E4 : rendue visible au client) ──────

    @Nested
    @DisplayName("describePolicy(): image exposable = mêmes règles que la validation")
    class PolicyDescription {

        @Test
        void creatableKinds_areDepartmentAndStorageArea() {
            assertEquals(java.util.List.of("DEPARTMENT", "STORAGE_AREA"), policy.describePolicy().creatableKinds());
        }

        @Test
        void root_rule_onlyAllowsStoreParentType_withChildrenKinds() {
            var rule = policy.describePolicy().kindRules().stream()
                    .filter(r -> r.parentKind().equals("ROOT"))
                    .findFirst().orElseThrow();
            assertEquals(java.util.List.of("STORE"), rule.parentTypes());
            assertEquals(java.util.List.of("DEPARTMENT", "STORAGE_AREA"), rule.childKinds());
        }

        @Test
        void department_rule_allowsBothChildKinds_nothingForStorageArea() {
            var rules = policy.describePolicy().kindRules();
            var department = rules.stream()
                    .filter(r -> r.parentKind().equals("DEPARTMENT"))
                    .findFirst().orElseThrow();
            var storageArea = rules.stream()
                    .filter(r -> r.parentKind().equals("STORAGE_AREA"))
                    .findFirst().orElseThrow();
            assertEquals(java.util.List.of(), department.parentTypes());
            assertEquals(java.util.List.of("DEPARTMENT", "STORAGE_AREA"), department.childKinds());
            assertEquals(java.util.List.of(), storageArea.childKinds());
        }

        @Test
        void describedRules_matchValidationBehavior() {
            var rules = policy.describePolicy();
            // ROOT non-STORE (HOME) décrit sans enfants → homeValidation rejette
            var homeRoot = loc("DOMICILE", LocationType.HOME, LocationKind.ROOT);
            var rayon = department("RAYON_X");
            var homeRule = rules.kindRules().stream()
                    .filter(r -> r.parentKind().equals("ROOT"))
                    .findFirst().orElseThrow();
            assertEquals(false, homeRule.parentTypes().contains("HOME"));
            assertThrows(DomainException.class, () -> policy.validateForCreate(rayon, homeRoot));
        }
    }

    // ── Root-level creation ─────────────────────────────────────

    @Nested
    @DisplayName("Root-level creation (parent = null)")
    class RootLevelCreation {

        @Test
        @DisplayName("ROOT sans parent → autorisé")
        void rootWithoutParent_allowed() {
            StockLocationJpa magasin = root("MAGASIN");
            assertDoesNotThrow(() -> policy.validateForCreate(magasin, null));
        }

        @Test
        @DisplayName("DEPARTMENT sans parent → interdit")
        void departmentWithoutParent_rejected() {
            StockLocationJpa rayon = department("RAYON_1");
            assertThrows(DomainException.class, () -> policy.validateForCreate(rayon, null));
        }

        @Test
        @DisplayName("STORAGE_AREA sans parent → interdit")
        void storageAreaWithoutParent_rejected() {
            StockLocationJpa reserve = storageArea("RESERVE_1");
            assertThrows(DomainException.class, () -> policy.validateForCreate(reserve, null));
        }
    }

    // ── Children of ROOT ────────────────────────────────────────

    @Nested
    @DisplayName("Children of ROOT (Magasin)")
    class ChildrenOfRoot {

        @Test
        @DisplayName("ROOT → DEPARTMENT (Rayon) → autorisé")
        void rootToDepartment_allowed() {
            StockLocationJpa magasin = root("MAGASIN");
            StockLocationJpa rayon = department("RAYON_1");
            assertDoesNotThrow(() -> policy.validateForCreate(rayon, magasin));
        }

        @Test
        @DisplayName("ROOT → STORAGE_AREA (Réserve) → autorisé")
        void rootToStorageArea_allowed() {
            StockLocationJpa magasin = root("MAGASIN");
            StockLocationJpa reserve = storageArea("RESERVE_1");
            assertDoesNotThrow(() -> policy.validateForCreate(reserve, magasin));
        }

        @Test
        @DisplayName("ROOT → ROOT → interdit")
        void rootToRoot_rejected() {
            StockLocationJpa magasin = root("MAGASIN");
            StockLocationJpa anotherRoot = root("AUTRE_MAGASIN");
            assertThrows(DomainException.class, () -> policy.validateForCreate(anotherRoot, magasin));
        }
    }

    // ── Children of DEPARTMENT ───────────────────────────────────

    @Nested
    @DisplayName("Children of DEPARTMENT (Rayon)")
    class ChildrenOfDepartment {

        @Test
        @DisplayName("DEPARTMENT → DEPARTMENT (Sous-Rayon) → autorisé")
        void departmentToDepartment_allowed() {
            StockLocationJpa rayon = department("RAYON_1");
            StockLocationJpa sousRayon = department("RAYON_1_SOUS");
            assertDoesNotThrow(() -> policy.validateForCreate(sousRayon, rayon));
        }

        @Test
        @DisplayName("DEPARTMENT → STORAGE_AREA → autorisé")
        void departmentToStorageArea_allowed() {
            StockLocationJpa rayon = department("RAYON_1");
            StockLocationJpa reserve = storageArea("RAYON_1_RESERVE");
            assertDoesNotThrow(() -> policy.validateForCreate(reserve, rayon));
        }

        @Test
        @DisplayName("DEPARTMENT → ROOT → interdit")
        void departmentToRoot_rejected() {
            StockLocationJpa rayon = department("RAYON_1");
            StockLocationJpa fakeRoot = root("FAKE_ROOT");
            assertThrows(DomainException.class, () -> policy.validateForCreate(fakeRoot, rayon));
        }
    }

    // ── Children of STORAGE_AREA (feuille) ──────────────────────

    @Nested
    @DisplayName("Children of STORAGE_AREA (feuille)")
    class ChildrenOfStorageArea {

        @Test
        @DisplayName("STORAGE_AREA → DEPARTMENT → interdit")
        void storageAreaToDepartment_rejected() {
            StockLocationJpa reserve = storageArea("RESERVE_1");
            StockLocationJpa rayon = department("RAYON_INSIDE_RESERVE");
            assertThrows(DomainException.class, () -> policy.validateForCreate(rayon, reserve));
        }

        @Test
        @DisplayName("STORAGE_AREA → STORAGE_AREA → interdit")
        void storageAreaToStorageArea_rejected() {
            StockLocationJpa reserve = storageArea("RESERVE_1");
            StockLocationJpa subReserve = storageArea("SUB_RESERVE");
            assertThrows(DomainException.class, () -> policy.validateForCreate(subReserve, reserve));
        }
    }

    // ── Deep nesting (Magasin → Rayon → Sous-Rayon → Réserve) ──

    @Nested
    @DisplayName("Deep nesting: Magasin → Rayon → Sous-Rayon → Réserve")
    class DeepNesting {

        @Test
        @DisplayName("Chaîne complète Magasin → Rayon → Sous-Rayon → Réserve → autorisé")
        void fullChain_allowed() {
            StockLocationJpa magasin = root("MAGASIN");
            StockLocationJpa rayon = department("RAYON_FRUITS");
            StockLocationJpa sousRayon = department("RAYON_FRUITS_BIO");
            StockLocationJpa etagere = storageArea("ETAGERE_1");

            assertDoesNotThrow(() -> policy.validateForCreate(rayon, magasin));
            assertDoesNotThrow(() -> policy.validateForCreate(sousRayon, rayon));
            assertDoesNotThrow(() -> policy.validateForCreate(etagere, sousRayon));
        }
    }

    // ── Anti-cycle ──────────────────────────────────────────────

    @Nested
    @DisplayName("Anti-cycle")
    class AntiCycle {

        @Test
        @DisplayName("Un emplacement ne peut pas être son propre parent")
        void selfParent_rejected() {
            StockLocationJpa rayon = department("RAYON_1");
            assertThrows(DomainException.class, () -> policy.validateForCreate(rayon, rayon));
        }

        @Test
        @DisplayName("Un déplacement sous un descendant est rejeté")
        void descendantParent_rejected() {
            StockLocationJpa root = root("MAGASIN");
            StockLocationJpa location = department("RAYON_1");
            StockLocationJpa descendant = department("SOUS_RAYON");
            location.setParent(root);
            descendant.setParent(location);

            assertThrows(DomainException.class,
                    () -> policy.validateParentChange(location, descendant, root));
        }
    }

    @Nested
    @DisplayName("Parent lifecycle")
    class ParentLifecycle {

        @Test
        @DisplayName("Un enfant actif ne peut pas être créé sous un parent inactif")
        void activeChildUnderInactiveParent_rejected() {
            StockLocationJpa parent = root("MAGASIN");
            parent.setActive(false);
            StockLocationJpa child = department("RAYON_1");

            assertThrows(DomainException.class, () -> policy.validateForCreate(child, parent));
        }

        @Test
        @DisplayName("Un enfant inactif peut rester sous un parent inactif")
        void inactiveChildUnderInactiveParent_allowed() {
            StockLocationJpa parent = root("MAGASIN");
            parent.setActive(false);
            StockLocationJpa child = department("RAYON_1");
            child.setActive(false);

            assertDoesNotThrow(() -> policy.validateForCreate(child, parent));
        }

        @Test
        @DisplayName("Un emplacement non ROOT ne peut pas être détaché de son parent")
        void nonRootWithoutParent_rejected() {
            assertThrows(DomainException.class,
                    () -> policy.validateParentChange(department("RAYON_1"), null, root("MAGASIN")));
        }
    }
}
