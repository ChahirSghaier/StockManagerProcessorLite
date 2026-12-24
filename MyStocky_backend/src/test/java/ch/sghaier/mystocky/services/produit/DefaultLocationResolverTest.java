package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.exception.DomainException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DefaultLocationResolverTest {

    @Mock
    private JpaStockLocationRepository stockLocationRepository;
    @Mock
    private LocationFactory locationFactory;

    private DefaultLocationResolver resolver;

    @BeforeEach
    void setUp() {
        resolver = new DefaultLocationResolver(stockLocationRepository, locationFactory);
    }

    @Test
    void t1ShouldResolveDirectStorageArea() {
        StockLocationJpa store = newLocation("s-1", "MAGASIN", LocationType.STORE, LocationKind.ROOT, true);
        StockLocationJpa sa = newLocation("sa-1", "RAYON_A", LocationType.STORE, LocationKind.STORAGE_AREA, true);
        when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(store));
        when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(sa));

        String code = resolver.getDefaultLocationCode();

        assertEquals("RAYON_A", code);
    }

    @Test
    void t1bShouldResolveRootThatIsStorageArea() {
        StockLocationJpa store = newLocation("s-1", "MAGASIN", LocationType.STORE, LocationKind.STORAGE_AREA, true);
        when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(store));

        String code = resolver.getDefaultLocationCode();

        assertEquals("MAGASIN", code);
    }

    @Test
    void t2ShouldResolveDeepStorageArea() {
        StockLocationJpa store = newLocation("s-1", "MAGASIN", LocationType.STORE, LocationKind.ROOT, true);
        StockLocationJpa dept = newLocation("d-1", "RAYONS", LocationType.STORE, LocationKind.DEPARTMENT, true);
        StockLocationJpa sa = newLocation("sa-1", "RAYON_A", LocationType.STORE, LocationKind.STORAGE_AREA, true);
        when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(store));
        when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(dept));
        when(stockLocationRepository.findByParent_Code("RAYONS")).thenReturn(List.of(sa));

        String code = resolver.getDefaultLocationCode();

        assertEquals("RAYON_A", code);
    }

    @Test
    void t3ShouldTryMultipleStores() {
        StockLocationJpa storeA = newLocation("s-1", "STORE_A", LocationType.STORE, LocationKind.ROOT, true);
        StockLocationJpa deptA = newLocation("d-1", "DEPT_A", LocationType.STORE, LocationKind.DEPARTMENT, true);
        StockLocationJpa storeB = newLocation("s-2", "STORE_B", LocationType.STORE, LocationKind.ROOT, true);
        StockLocationJpa sa = newLocation("sa-1", "RAYON_B", LocationType.STORE, LocationKind.STORAGE_AREA, true);
        when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(storeA, storeB));
        when(stockLocationRepository.findByParent_Code("STORE_A")).thenReturn(List.of(deptA));
        when(stockLocationRepository.findByParent_Code("DEPT_A")).thenReturn(List.of());
        when(stockLocationRepository.findByParent_Code("STORE_B")).thenReturn(List.of(sa));

        String code = resolver.getDefaultLocationCode();

        assertEquals("RAYON_B", code);
    }

    @Test
    void t4ShouldThrowWhenNoStorageAreaExists() {
        StockLocationJpa store = newLocation("s-1", "MAGASIN", LocationType.STORE, LocationKind.ROOT, true);
        StockLocationJpa dept = newLocation("d-1", "RAYONS", LocationType.STORE, LocationKind.DEPARTMENT, true);
        when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(store));
        when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(dept));
        when(stockLocationRepository.findByParent_Code("RAYONS")).thenReturn(List.of());

        assertThrows(DomainException.class, () -> resolver.getDefaultLocationCode());
    }

    @Test
    void t5ShouldThrowWhenNoLocationExists() {
        when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of());

        assertThrows(DomainException.class, () -> resolver.getDefaultLocationCode());
    }

    @Test
    void t6ShouldAlwaysReturnStorageArea() {
        StockLocationJpa store = newLocation("s-1", "MAGASIN", LocationType.STORE, LocationKind.ROOT, true);
        StockLocationJpa sa = newLocation("sa-1", "RAYON_A", LocationType.STORE, LocationKind.STORAGE_AREA, true);
        when(stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE)).thenReturn(List.of(store));
        when(stockLocationRepository.findByParent_Code("MAGASIN")).thenReturn(List.of(sa));

        String code = resolver.getDefaultLocationCode();

        assertEquals("RAYON_A", code);
    }

    private StockLocationJpa newLocation(String id, String code, LocationType type, LocationKind kind, boolean active) {
        return newLocation(id, code, type, kind, active, 0);
    }

    private StockLocationJpa newLocation(String id, String code, LocationType type, LocationKind kind, boolean active, int displayOrder) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(id);
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(type);
        loc.setKind(kind);
        loc.setActive(active);
        loc.setDisplayOrder(displayOrder);
        loc.setCreatedAt(java.time.LocalDateTime.now());
        loc.setUpdatedAt(java.time.LocalDateTime.now());
        return loc;
    }
}
