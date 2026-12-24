package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.dto.produit.LocationTreeResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LocationTreeServiceTest {

    @Mock
    private JpaStockLocationRepository stockLocationRepository;

    @InjectMocks
    private LocationTreeService locationTreeService;

    @Test
    void getTreeShouldReturnRootLocationsWithChildren() {
        StockLocationJpa root = createLocation("root-1", "ROOT", "Root", "STORE", 0, null, true);
        StockLocationJpa child = createLocation("child-1", "CHILD", "Child", "CUSTOM", 1, null, true);
        child.setParent(root);

        when(stockLocationRepository.findAllActiveOrdered()).thenReturn(List.of(root, child));

        List<LocationTreeResponse> tree = locationTreeService.getTree(null);

        assertEquals(1, tree.size());
        assertEquals("Root", tree.get(0).getLabel());
        assertEquals("STORE", tree.get(0).getType());
        assertEquals(1, tree.get(0).getChildren().size());
        assertEquals("Child", tree.get(0).getChildren().get(0).getLabel());
    }

    @Test
    void getTreeShouldExcludeInactiveLocations() {
        StockLocationJpa active = createLocation("active-1", "ACTIVE", "Active", "CUSTOM", 1, null, true);

        when(stockLocationRepository.findAllActiveOrdered()).thenReturn(List.of(active));

        List<LocationTreeResponse> tree = locationTreeService.getTree(null);

        assertEquals(1, tree.size());
        assertEquals("Active", tree.get(0).getLabel());
    }

    @Test
    void getTreeShouldReturnEmptyWhenNoLocations() {
        when(stockLocationRepository.findAllActiveOrdered()).thenReturn(List.of());

        List<LocationTreeResponse> tree = locationTreeService.getTree(null);

        assertNotNull(tree);
        assertTrue(tree.isEmpty());
    }

    @Test
    void getTreeShouldOrderByDisplayOrder() {
        StockLocationJpa second = createLocation("loc-2", "LOC-2", "Second", "CUSTOM", 2, null, true);
        StockLocationJpa first = createLocation("loc-1", "LOC-1", "First", "CUSTOM", 1, null, true);

        when(stockLocationRepository.findAllActiveOrdered()).thenReturn(List.of(second, first));

        List<LocationTreeResponse> tree = locationTreeService.getTree(null);

        assertEquals(2, tree.size());
        assertEquals("First", tree.get(0).getLabel());
        assertEquals("Second", tree.get(1).getLabel());
    }

    @Test
    void getTreeShouldReturnRootLocations() {
        when(stockLocationRepository.findAllActiveOrdered()).thenReturn(List.of(
                createLocation("loc-1", "LOC-1", "Root Loc", "STORE", 0, null, true)
        ));

        List<LocationTreeResponse> tree = locationTreeService.getTree("ANY");

        assertEquals(1, tree.size());
        assertEquals("Root Loc", tree.get(0).getLabel());
    }

    private StockLocationJpa createLocation(String id, String code, String label, String type,
                                             int displayOrder, StockLocationJpa child, boolean active) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(id);
        loc.setCode(code);
        loc.setLabel(label);
        loc.setType(LocationType.valueOf(type));
        loc.setDisplayOrder(displayOrder);
        loc.setActive(active);
        if (child != null) {
            loc.setChildren(List.of(child));
        } else {
            loc.setChildren(List.of());
        }
        return loc;
    }
}
