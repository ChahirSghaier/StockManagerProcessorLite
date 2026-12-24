package ch.sghaier.mystocky.domain.location;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.services.stock.LocationHierarchyPolicy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class LocationFactoryTest {

    private LocationFactory factory;
    private StockLocationJpa storeRoot;

    @BeforeEach
    void setUp() {
        factory = new LocationFactory(new LocationHierarchyPolicy());
    }

    @Nested
    class CreateSystemRoot {

        @Test
        void storeRoot_setsCorrectTypeAndKind() {
            StockLocationJpa root = factory.createSystemRoot(LocationType.STORE, "MAGASIN");
            assertEquals(LocationType.STORE, root.getType());
            assertEquals(LocationKind.ROOT, root.getKind());
            assertEquals("MAGASIN", root.getCode());
            assertTrue(root.getActive());
            assertNull(root.getParent());
        }

        @Test
        void reserveRoot_isRejected() {
            assertThrows(DomainException.class,
                    () -> factory.createSystemRoot(LocationType.RESERVE, "RESERVE"));
        }

        @Test
        void vehicleRoot_isRejected() {
            assertThrows(DomainException.class,
                    () -> factory.createSystemRoot(LocationType.VEHICLE, "VEHICULE"));
        }

        @Test
        void customTypeAsRoot_isRejected() {
            assertThrows(DomainException.class,
                    () -> factory.createSystemRoot(LocationType.CUSTOM, "CUSTOM"));
        }

        @Test
        void wrongCodeForType_isRejected() {
            assertThrows(DomainException.class,
                    () -> factory.createSystemRoot(LocationType.STORE, "WRONG_CODE"));
        }
    }

    @Nested
    class CreateChild {

        @BeforeEach
        void setUp() {
            storeRoot = factory.createSystemRoot(LocationType.STORE, "MAGASIN");
        }

        @Test
        void department_underStore_setsCorrectFields() {
            StockLocationJpa child = factory.createChild(storeRoot, "Rayon boissons", LocationKind.DEPARTMENT);
            assertEquals(LocationType.CUSTOM, child.getType());
            assertEquals(LocationKind.DEPARTMENT, child.getKind());
            assertEquals("Rayon boissons", child.getLabel());
            assertNotNull(child.getCode());
            assertTrue(child.getCode().startsWith("MAGASIN_"));
            assertEquals(storeRoot, child.getParent());
            assertTrue(child.getActive());
        }

        @Test
        void storageArea_underStore_setsCorrectFields() {
            StockLocationJpa child = factory.createChild(storeRoot, "Zone stock arriere", LocationKind.STORAGE_AREA);
            assertEquals(LocationKind.STORAGE_AREA, child.getKind());
            assertEquals(LocationType.CUSTOM, child.getType());
        }

        @Test
        void rootKindAsChild_isRejected() {
            assertThrows(DomainException.class,
                    () -> factory.createChild(storeRoot, "Test", LocationKind.ROOT));
        }

        @Test
        void nullParent_isRejected() {
            assertThrows(DomainException.class,
                    () -> factory.createChild(null, "Test", LocationKind.DEPARTMENT));
        }

        @Test
        void emptyLabel_isRejected() {
            assertThrows(DomainException.class,
                    () -> factory.createChild(storeRoot, "", LocationKind.DEPARTMENT));
        }

        @Test
        void blankLabel_isRejected() {
            assertThrows(DomainException.class,
                    () -> factory.createChild(storeRoot, "   ", LocationKind.DEPARTMENT));
        }
    }

    @Nested
    class HierarchyDepth {

        @BeforeEach
        void setUp() {
            storeRoot = factory.createSystemRoot(LocationType.STORE, "MAGASIN");
        }

        @Test
        void depth2_isAllowed() {
            StockLocationJpa dept = factory.createChild(storeRoot, "Rayon A", LocationKind.DEPARTMENT);
            assertNotNull(dept);
            assertEquals(0, dept.getDisplayOrder());
        }

        @Test
        void departmentUnderDepartment_isAllowed_atDepth3() {
            // SITE(1) → ZONE(2) → EMPLACEMENT(3) — still within MAX_DEPTH=3
            StockLocationJpa dept = factory.createChild(storeRoot, "Rayon A", LocationKind.DEPARTMENT);
            StockLocationJpa sub = factory.createChild(dept, "Sous-rayon", LocationKind.DEPARTMENT);
            assertNotNull(sub);
            assertEquals(LocationKind.DEPARTMENT, sub.getKind());
        }

        @Test
        void depth4_isRejected_S16() {
            // SITE(1) → ZONE(2) → EMPLACEMENT(3) → ❌ LEVEL 4
            StockLocationJpa dept = factory.createChild(storeRoot, "Rayon A", LocationKind.DEPARTMENT);
            StockLocationJpa sub = factory.createChild(dept, "Sous-rayon", LocationKind.DEPARTMENT);
            // sub is at level 3, adding a child would be level 4 → rejected
            DomainException ex = assertThrows(DomainException.class,
                    () -> factory.createChild(sub, "Trop profond", LocationKind.STORAGE_AREA));
            assertTrue(ex.getMessage().contains("Profondeur maximale"));
        }

        @Test
        void storageAreaUnderStorageArea_isRejected() {
            StockLocationJpa area = factory.createChild(storeRoot, "Zone stock", LocationKind.STORAGE_AREA);
            assertThrows(DomainException.class,
                    () -> factory.createChild(area, "Sous-zone", LocationKind.STORAGE_AREA));
        }

        @Test
        void computeLevel_root_returns1() {
            assertEquals(1, LocationFactory.computeLevel(storeRoot));
        }

        @Test
        void computeLevel_zone_returns2() {
            StockLocationJpa dept = factory.createChild(storeRoot, "Rayon", LocationKind.DEPARTMENT);
            assertEquals(2, LocationFactory.computeLevel(dept));
        }

        @Test
        void computeLevel_emplacement_returns3() {
            StockLocationJpa dept = factory.createChild(storeRoot, "Rayon", LocationKind.DEPARTMENT);
            StockLocationJpa sub = factory.createChild(dept, "Étagère", LocationKind.STORAGE_AREA);
            assertEquals(3, LocationFactory.computeLevel(sub));
        }
    }

    @Nested
    class CodeGeneration {

        @Test
        void childCode_derivesFromParentAndLabel() {
            StockLocationJpa root = factory.createSystemRoot(LocationType.STORE, "MAGASIN");
            StockLocationJpa child = factory.createChild(root, "Rayon boissons", LocationKind.DEPARTMENT);
            assertTrue(child.getCode().startsWith("MAGASIN_"));
        }

        @Test
        void childCode_truncatesLongLabels() {
            StockLocationJpa root = factory.createSystemRoot(LocationType.STORE, "MAGASIN");
            StockLocationJpa child = factory.createChild(root, "Rayon boissons non alcoolisees et jus de fruits", LocationKind.DEPARTMENT);
            assertTrue(child.getCode().length() <= 28); // "MAGASIN_" + 20 chars
        }
    }
}
