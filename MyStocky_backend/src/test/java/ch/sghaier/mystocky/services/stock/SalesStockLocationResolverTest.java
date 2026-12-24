package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.stock.SalesStockContextResponse;
import ch.sghaier.mystocky.exception.DomainException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SalesStockLocationResolverTest {

    @Mock
    private JpaStockLocationRepository stockLocationRepository;

    @InjectMocks
    private SalesStockLocationResolver resolver;

    @Test
    void shouldReturnDefaultLocationCode() {
        StockLocationJpa loc = createLocation("loc-1", "MAG-STORE", "Magasin principal");
        when(stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE)).thenReturn(List.of(loc));

        String code = resolver.resolveSalesLocationCode();
        assertEquals("MAG-STORE", code);
    }

    @Test
    void shouldThrowWhenNoActiveStoreLocation() {
        when(stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE)).thenReturn(List.of());

        assertThrows(DomainException.class, () -> resolver.resolveSalesLocationCode());
    }

    @Test
    void shouldReturnContext() {
        StockLocationJpa loc = createLocation("loc-1", "MAG-STORE", "Magasin principal");
        when(stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE)).thenReturn(List.of(loc));

        SalesStockContextResponse ctx = resolver.getSalesContext();
        assertEquals("loc-1", ctx.getLocationId());
        assertEquals("MAG-STORE", ctx.getLocationCode());
        assertEquals("Magasin principal", ctx.getLabel());
    }

    @Test
    void shouldThrowContextWhenNoActiveStoreLocation() {
        when(stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE)).thenReturn(List.of());

        assertThrows(DomainException.class, () -> resolver.getSalesContext());
    }

    @Test
    void shouldPickLowestDisplayOrderThenLowestIdAmongRootStores() {
        StockLocationJpa lower = createLocation("loc-1", "STORE_LOW", "Premier");
        lower.setDisplayOrder(100);
        StockLocationJpa higher = createLocation("loc-2", "STORE_HIGH", "Second");
        higher.setDisplayOrder(200);
        when(stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE)).thenReturn(List.of(lower, higher));

        assertEquals("STORE_LOW", resolver.resolveSalesLocationCode());
        assertEquals("loc-1", resolver.getSalesContext().getLocationId());

        StockLocationJpa lowId = createLocation("a-1", "STORE_A", "A");
        lowId.setDisplayOrder(100);
        StockLocationJpa highId = createLocation("b-1", "STORE_B", "B");
        highId.setDisplayOrder(100);
        when(stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE)).thenReturn(List.of(lowId, highId));

        assertEquals("STORE_A", resolver.resolveSalesLocationCode());
    }

    // === Recursive 3-level hierarchy tests (ROOT → DEPARTMENT → STORAGE_AREA) ===

    @Test
    void shouldResolve3LevelHierarchyThroughDepartment() {
        StockLocationJpa root = createLocation("root-1", "MAGASIN", "Magasin");
        root.setKind(LocationKind.ROOT);
        root.setType(LocationType.STORE);
        when(stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE)).thenReturn(List.of(root));

        StockLocationJpa dept = createLocation("dept-1", "MAGASIN_BOISSONS", "Boissons");
        dept.setKind(LocationKind.DEPARTMENT);
        when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(dept));

        StockLocationJpa storage = createLocation("sa-1", "RAYON-BOISSONS", "Rayon Boissons");
        storage.setKind(LocationKind.STORAGE_AREA);
        when(stockLocationRepository.findByParent_Code("MAGASIN_BOISSONS")).thenReturn(List.of(storage));

        String code = resolver.resolveSalesLocationCode();
        assertEquals("RAYON-BOISSONS", code);
    }

    @Test
    void shouldResolve3LevelHierarchyWithDeterministicOrdering() {
        StockLocationJpa root = createLocation("root-1", "MAGASIN", "Magasin");
        root.setKind(LocationKind.ROOT);
        root.setType(LocationType.STORE);
        when(stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE)).thenReturn(List.of(root));

        StockLocationJpa dept = createLocation("dept-1", "DEPT-A", "Dept A");
        dept.setKind(LocationKind.DEPARTMENT);
        dept.setDisplayOrder(10);
        StockLocationJpa dept2 = createLocation("dept-2", "DEPT-B", "Dept B");
        dept2.setKind(LocationKind.DEPARTMENT);
        dept2.setDisplayOrder(20);
        when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(dept2, dept));

        StockLocationJpa saA1 = createLocation("sa-a1", "RAYON-A1", "Rayon A1");
        saA1.setKind(LocationKind.STORAGE_AREA);
        saA1.setDisplayOrder(5);
        when(stockLocationRepository.findByParent_Code("DEPT-A")).thenReturn(List.of(saA1));

        // DEPT-A has displayOrder=10, so it's searched first → RAYON-A1 found first
        String code = resolver.resolveSalesLocationCode();
        assertEquals("RAYON-A1", code);
    }

    @Test
    void shouldResolveToStorageAreaWhenGivenStorageArea() {
        StockLocationJpa sa = createLocation("sa-1", "RAYON-BOISSONS", "Rayon Boissons");
        sa.setKind(LocationKind.STORAGE_AREA);
        when(stockLocationRepository.findByCode("RAYON-BOISSONS")).thenReturn(Optional.of(sa));

        String resolved = resolver.resolveToStorageArea("RAYON-BOISSONS");
        assertEquals("RAYON-BOISSONS", resolved);
    }

    @Test
    void shouldAcceptDepartmentAsExitLocationWithoutRedistributingStock() {
        StockLocationJpa dept = createLocation("dept-1", "MAGASIN_BOISSONS", "Boissons");
        dept.setKind(LocationKind.DEPARTMENT);
        when(stockLocationRepository.findByCode("MAGASIN_BOISSONS")).thenReturn(Optional.of(dept));

        assertEquals("MAGASIN_BOISSONS", resolver.resolveToStorageArea("MAGASIN_BOISSONS"));
    }

    @Test
    void shouldAcceptStoreRootAsExitLocationWithoutRedistributingStock() {
        StockLocationJpa root = createLocation("root-1", "MAGASIN", "Magasin");
        root.setKind(LocationKind.ROOT);
        root.setType(LocationType.STORE);
        when(stockLocationRepository.findByCode("MAGASIN")).thenReturn(Optional.of(root));

        assertEquals("MAGASIN", resolver.resolveToStorageArea("MAGASIN"));
    }

    @Test
    void shouldRejectUnknownLocationRatherThanUseDefault() {
        when(stockLocationRepository.findByCode("UNKNOWN")).thenReturn(Optional.empty());

        assertThrows(DomainException.class, () -> resolver.resolveToStorageArea("UNKNOWN"));
    }

    @Test
    void shouldRejectMissingLocationRatherThanUseDefault() {
        assertThrows(DomainException.class, () -> resolver.resolveToStorageArea(null));
    }

    private StockLocationJpa createLocation(String id, String code, String label) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(id);
        loc.setCode(code);
        loc.setLabel(label);
        loc.setActive(true);
        loc.setType(LocationType.STORE);
        loc.setKind(LocationKind.STORAGE_AREA);
        return loc;
    }
}
