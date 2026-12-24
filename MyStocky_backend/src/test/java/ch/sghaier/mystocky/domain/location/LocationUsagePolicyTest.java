package ch.sghaier.mystocky.domain.location;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.exception.DomainException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LocationUsagePolicyTest {

    // ── Helpers ──────────────────────────────────────────────────

    private StockLocationJpa loc(String code, LocationKind kind, boolean active) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(UUID.randomUUID().toString());
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(kind == LocationKind.ROOT ? LocationType.STORE : LocationType.CUSTOM);
        loc.setKind(kind);
        loc.setActive(active);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        return loc;
    }

    private StockLocationJpa storageArea(String code, boolean active) {
        return loc(code, LocationKind.STORAGE_AREA, active);
    }

    private StockLocationJpa department(String code, boolean active) {
        return loc(code, LocationKind.DEPARTMENT, active);
    }

    private StockLocationJpa root(String code, boolean active) {
        return loc(code, LocationKind.ROOT, active);
    }

    private StockLocationJpa homeRoot(String code, boolean active) {
        StockLocationJpa loc = loc(code, LocationKind.ROOT, active);
        loc.setType(LocationType.HOME);
        return loc;
    }

    // ── isOperationalLocation ────────────────────────────────────

    @Nested
    @DisplayName("isOperationalLocation()")
    class IsOperationalLocation {

        @Test
        @DisplayName("ACTIVE STORAGE_AREA → true")
        void activeStorageArea_returnsTrue() {
            assertTrue(LocationUsagePolicy.isOperationalLocation(storageArea("ETAGERE_A", true)));
        }

        @Test
        @DisplayName("INACTIVE STORAGE_AREA → false")
        void inactiveStorageArea_returnsFalse() {
            assertFalse(LocationUsagePolicy.isOperationalLocation(storageArea("ETAGERE_A", false)));
        }

        @Test
        @DisplayName("ACTIVE DEPARTMENT → true")
        void activeDepartment_returnsTrue() {
            assertTrue(LocationUsagePolicy.isOperationalLocation(department("BOISSONS", true)));
        }

        @Test
        @DisplayName("ACTIVE ROOT STORE → true")
        void activeRootStore_returnsTrue() {
            assertTrue(LocationUsagePolicy.isOperationalLocation(root("MAGASIN", true)));
        }

        @Test
        @DisplayName("ACTIVE ROOT HOME → false")
        void activeRootHome_returnsFalse() {
            assertFalse(LocationUsagePolicy.isOperationalLocation(homeRoot("DOMICILE", true)));
        }

        @Test
        @DisplayName("null → false")
        void nullLocation_returnsFalse() {
            assertFalse(LocationUsagePolicy.isOperationalLocation(null));
        }
    }

    // ── validateForMovement ──────────────────────────────────────

    @Nested
    @DisplayName("validateForMovement()")
    class ValidateForMovement {

        @Test
        @DisplayName("ACTIVE STORAGE_AREA pour ENTRY → OK")
        void activeStorageAreaForEntry_ok() {
            assertDoesNotThrow(() ->
                    LocationUsagePolicy.validateForMovement(storageArea("ETAGERE_A", true), MovementContext.ENTRY));
        }

        @Test
        @DisplayName("ACTIVE STORAGE_AREA pour EXIT → OK")
        void activeStorageAreaForExit_ok() {
            assertDoesNotThrow(() ->
                    LocationUsagePolicy.validateForMovement(storageArea("ETAGERE_A", true), MovementContext.EXIT));
        }

        @Test
        @DisplayName("ACTIVE STORAGE_AREA pour TRANSFER_SOURCE → OK")
        void activeStorageAreaForTransferSource_ok() {
            assertDoesNotThrow(() ->
                    LocationUsagePolicy.validateForMovement(storageArea("ETAGERE_A", true), MovementContext.TRANSFER_SOURCE));
        }

        @Test
        @DisplayName("ACTIVE STORAGE_AREA pour TRANSFER_DESTINATION → OK")
        void activeStorageAreaForTransferDest_ok() {
            assertDoesNotThrow(() ->
                    LocationUsagePolicy.validateForMovement(storageArea("ETAGERE_A", true), MovementContext.TRANSFER_DESTINATION));
        }

        @Test
        @DisplayName("ACTIVE STORAGE_AREA pour RECEIVING → OK")
        void activeStorageAreaForReceiving_ok() {
            assertDoesNotThrow(() ->
                    LocationUsagePolicy.validateForMovement(storageArea("ETAGERE_A", true), MovementContext.RECEIVING));
        }

        @Test
        @DisplayName("INACTIVE STORAGE_AREA pour ENTRY → REJETÉ")
        void inactiveStorageAreaForEntry_rejected() {
            DomainException ex = assertThrows(DomainException.class, () ->
                    LocationUsagePolicy.validateForMovement(storageArea("ETAGERE_A", false), MovementContext.ENTRY));
            assertTrue(ex.getMessage().contains("inactive"));
        }

        @Test
        @DisplayName("ACTIVE DEPARTMENT pour ENTRY → OK")
        void activeDepartmentForEntry_ok() {
            assertDoesNotThrow(() ->
                    LocationUsagePolicy.validateForMovement(department("BOISSONS", true), MovementContext.ENTRY));
        }

        @Test
        @DisplayName("ARCHIVED DEPARTMENT pour EXIT → REJETÉ")
        void archivedDepartmentForExit_rejected() {
            DomainException ex = assertThrows(DomainException.class, () ->
                    LocationUsagePolicy.validateForMovement(department("BOISSONS", false), MovementContext.EXIT));
            assertTrue(ex.getMessage().contains("inactive"));
        }

        @Test
        @DisplayName("null pour ENTRY → REJETÉ")
        void nullForEntry_rejected() {
            DomainException ex = assertThrows(DomainException.class, () ->
                    LocationUsagePolicy.validateForMovement(null, MovementContext.ENTRY));
            assertTrue(ex.getMessage().contains("introuvable"));
        }

        @Test
        @DisplayName("ACTIVE ROOT STORE pour TRANSFER_DEST → OK")
        void activeRootForTransferDest_ok() {
            assertDoesNotThrow(() ->
                    LocationUsagePolicy.validateForMovement(root("MAGASIN", true), MovementContext.TRANSFER_DESTINATION));
        }

        @Test
        @DisplayName("ACTIVE ROOT HOME pour EXIT → REJETÉ")
        void activeHomeRootForExit_rejected() {
            DomainException ex = assertThrows(DomainException.class, () ->
                    LocationUsagePolicy.validateForMovement(homeRoot("DOMICILE", true), MovementContext.EXIT));
            assertTrue(ex.getMessage().contains("non opérationnelle"));
        }
    }

    // ── validateActivation ───────────────────────────────────────

    @Nested
    @DisplayName("validateActivation()")
    class ValidateActivation {

        @Test
        @DisplayName("INACTIVE STORAGE_AREA sans parent → OK")
        void inactiveStorageAreaNoParent_ok() {
            StockLocationJpa loc = storageArea("ETAGERE_A", false);
            loc.setParent(null);
            assertDoesNotThrow(() -> LocationUsagePolicy.validateActivation(loc));
        }

        @Test
        @DisplayName("ACTIVE STORAGE_AREA → REJETÉ (déjà actif)")
        void alreadyActive_rejected() {
            DomainException ex = assertThrows(DomainException.class, () ->
                    LocationUsagePolicy.validateActivation(storageArea("ETAGERE_A", true)));
            assertTrue(ex.getMessage().contains("déjà active"));
        }

        @Test
        @DisplayName("INACTIVE STORAGE_AREA avec parent INACTIF → REJETÉ")
        void inactiveParent_rejected() {
            StockLocationJpa parent = department("BOISSONS", false);
            StockLocationJpa child = storageArea("ETAGERE_A", false);
            child.setParent(parent);
            DomainException ex = assertThrows(DomainException.class, () ->
                    LocationUsagePolicy.validateActivation(child));
            assertTrue(ex.getMessage().contains("parent"));
            assertTrue(ex.getMessage().contains("inactif"));
        }

        @Test
        @DisplayName("INACTIVE STORAGE_AREA avec parent ACTIF → OK")
        void inactiveChildWithActiveParent_ok() {
            StockLocationJpa parent = department("BOISSONS", true);
            StockLocationJpa child = storageArea("ETAGERE_A", false);
            child.setParent(parent);
            assertDoesNotThrow(() -> LocationUsagePolicy.validateActivation(child));
        }

        @Test
        @DisplayName("null → REJETÉ")
        void nullLocation_rejected() {
            DomainException ex = assertThrows(DomainException.class, () ->
                    LocationUsagePolicy.validateActivation(null));
            assertTrue(ex.getMessage().contains("introuvable"));
        }
    }

    // ── Convergence matrix ───────────────────────────────────────

    @Nested
    @DisplayName("Matrice de convergence S17.2.1 → S17.2.2")
    class ConvergenceMatrix {

        @Test
        @DisplayName("Tous les flux ENTRY/RECEIVING/EXIT/TRANSFER utilisent la même policy")
        void allFlowsUseSamePolicy() {
            StockLocationJpa valid = storageArea("ETAGERE_A", true);
            StockLocationJpa validDepartment = department("BOISSONS", true);
            StockLocationJpa validRoot = root("MAGASIN", true);
            StockLocationJpa inactive = storageArea("ETAGERE_A", false);
            StockLocationJpa wrongKind = homeRoot("DOMICILE", true);

            for (MovementContext ctx : MovementContext.values()) {
                // Cas valide : tous les flux acceptent
                assertDoesNotThrow(() -> LocationUsagePolicy.validateForMovement(valid, ctx),
                        ctx + " devrait accepter une location opérationnelle");
                assertDoesNotThrow(() -> LocationUsagePolicy.validateForMovement(validDepartment, ctx),
                        ctx + " devrait accepter une zone active");
                assertDoesNotThrow(() -> LocationUsagePolicy.validateForMovement(validRoot, ctx),
                        ctx + " devrait accepter un Site STORE actif");

                // Cas inactif : tous les flux rejettent
                DomainException exInactive = assertThrows(DomainException.class, () ->
                        LocationUsagePolicy.validateForMovement(inactive, ctx),
                        ctx + " devrait rejeter une location inactive");
                assertTrue(exInactive.getMessage().contains("inactive"));

                // Cas mauvais kind : tous les flux rejettent
                DomainException exKind = assertThrows(DomainException.class, () ->
                        LocationUsagePolicy.validateForMovement(wrongKind, ctx),
                        ctx + " devrait rejeter un DEPARTMENT");
                assertTrue(exKind.getMessage().contains("non opérationnelle"));
            }
        }
    }
}
