package ch.sghaier.mystocky.domain.location;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class LocationFactoryIntegrationTest {

    @MockBean
    private ReceivingLocationPort receivingLocationPort;

    @Autowired
    private LocationFactory locationFactory;

    @Autowired
    private JpaStockLocationRepository stockLocationRepository;

    private final List<String> createdLocationIds = new ArrayList<>();

    @AfterEach
    void cleanup() {
        createdLocationIds.forEach(id -> stockLocationRepository.deleteById(id));
        createdLocationIds.clear();
    }

    @Test
    void createSystemRoot_persistsInDatabase() {
        StockLocationJpa root = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        stockLocationRepository.save(root);
        createdLocationIds.add(root.getId());

        StockLocationJpa found = stockLocationRepository.findById(root.getId()).orElseThrow();
        assertEquals(LocationType.STORE, found.getType());
        assertEquals(LocationKind.ROOT, found.getKind());
        assertEquals("MAGASIN", found.getCode());
        assertNull(found.getParent());
        assertTrue(found.getActive());
    }

    @Test
    void createChild_persistsUnderParent() {
        StockLocationJpa root = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        stockLocationRepository.save(root);
        createdLocationIds.add(root.getId());

        StockLocationJpa child = locationFactory.createChild(root, "Rayon boissons", LocationKind.DEPARTMENT);
        stockLocationRepository.save(child);
        createdLocationIds.add(child.getId());

        StockLocationJpa found = stockLocationRepository.findById(child.getId()).orElseThrow();
        assertEquals(LocationType.CUSTOM, found.getType());
        assertEquals(LocationKind.DEPARTMENT, found.getKind());
        assertEquals(root.getId(), found.getParent().getId());
        assertTrue(found.getCode().startsWith("MAGASIN_"));
    }

    @Test
    void createSystemRoot_reserve_isRejected() {
        assertThrows(DomainException.class,
                () -> locationFactory.createSystemRoot(LocationType.RESERVE, "RESERVE"));
    }

    @Test
    void createChild_storageArea_persistsCorrectly() {
        StockLocationJpa root = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        stockLocationRepository.save(root);
        createdLocationIds.add(root.getId());

        StockLocationJpa child = locationFactory.createChild(root, "Zone stock", LocationKind.STORAGE_AREA);
        stockLocationRepository.save(child);
        createdLocationIds.add(child.getId());

        StockLocationJpa found = stockLocationRepository.findById(child.getId()).orElseThrow();
        assertEquals(LocationKind.STORAGE_AREA, found.getKind());
    }

    @Test
    void customTypeAsRoot_rejected() {
        assertThrows(DomainException.class,
                () -> locationFactory.createSystemRoot(LocationType.CUSTOM, "CUSTOM"));
    }

    @Test
    void rootKindAsChild_rejected() {
        StockLocationJpa root = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        stockLocationRepository.save(root);
        createdLocationIds.add(root.getId());

        assertThrows(DomainException.class,
                () -> locationFactory.createChild(root, "Test", LocationKind.ROOT));
    }

    @Test
    void nullParent_rejected() {
        assertThrows(DomainException.class,
                () -> locationFactory.createChild(null, "Test", LocationKind.DEPARTMENT));
    }

    @Test
    void departmentUnderDepartment_allowed() {
        StockLocationJpa root = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        stockLocationRepository.save(root);
        createdLocationIds.add(root.getId());

        StockLocationJpa dept = locationFactory.createChild(root, "Rayon A", LocationKind.DEPARTMENT);
        stockLocationRepository.save(dept);
        createdLocationIds.add(dept.getId());

        StockLocationJpa sub = locationFactory.createChild(dept, "Sous-rayon", LocationKind.DEPARTMENT);
        stockLocationRepository.save(sub);
        createdLocationIds.add(sub.getId());
        assertEquals(LocationKind.DEPARTMENT, sub.getKind());
    }

    @Test
    void storageAreaIsLeaf_rejected() {
        StockLocationJpa root = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        stockLocationRepository.save(root);
        createdLocationIds.add(root.getId());

        StockLocationJpa area = locationFactory.createChild(root, "Zone stock arriere", LocationKind.STORAGE_AREA);
        stockLocationRepository.save(area);
        createdLocationIds.add(area.getId());

        assertThrows(DomainException.class,
                () -> locationFactory.createChild(area, "Sous-zone", LocationKind.STORAGE_AREA));
    }

    @Test
    void storeRoot_hasCorrectSortOrder() {
        StockLocationJpa root = locationFactory.createSystemRoot(LocationType.STORE, "MAGASIN");
        assertEquals(100, root.getDisplayOrder());
    }

    @Test
    void vehicleRoot_isRejected() {
        assertThrows(DomainException.class,
                () -> locationFactory.createSystemRoot(LocationType.VEHICLE, "VEHICULE"));
    }
}
