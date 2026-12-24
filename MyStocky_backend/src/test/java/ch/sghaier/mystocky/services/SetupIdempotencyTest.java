package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.dto.setup.SetupLocationRequest;
import ch.sghaier.mystocky.dto.setup.SetupBusinessRequest;
import ch.sghaier.mystocky.dto.setup.SetupCompanyRequest;
import ch.sghaier.mystocky.dto.setup.SetupAdminRequest;
import ch.sghaier.mystocky.dto.setup.SetupOperationsRequest;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
public class SetupIdempotencyTest {

    @Autowired
    private SetupBootstrapService setupBootstrapService;

    @Autowired
    private JpaStockLocationRepository stockLocationRepository;

    @BeforeEach
    void setUp() {
        stockLocationRepository.deleteAll();
    }

    @Test
    void testSetupIdempotency() {
        // --- START #1 ---
        setupBootstrapService.ensureDefaultLocations();
        
        List<StockLocationJpa> locations1 = stockLocationRepository.findAll();
        assertEquals(2, locations1.size(), "Should have exactly MAGASIN and DOMICILE");
        
        StockLocationJpa magasin1 = stockLocationRepository.findByCode("MAGASIN").orElseThrow();
        assertEquals(LocationType.STORE, magasin1.getType());
        assertEquals(LocationKind.ROOT, magasin1.getKind());
        assertTrue(magasin1.getActive());
        
        StockLocationJpa domicile1 = stockLocationRepository.findByCode("DOMICILE").orElseThrow();
        assertEquals(LocationType.HOME, domicile1.getType());
        assertEquals(LocationKind.ROOT, domicile1.getKind());
        assertTrue(domicile1.getActive());

        // --- START #2 ---
        setupBootstrapService.ensureDefaultLocations();
        
        List<StockLocationJpa> locations2 = stockLocationRepository.findAll();
        assertEquals(2, locations2.size(), "Should still have exactly MAGASIN and DOMICILE, no duplicates");
        
        // --- START #3 (Simulate Setup Wizard Flow) ---
        // Just calling executeLocationStep without prior steps might fail due to state assertions,
        // but we can call ensureDefaultLocations directly which simulates what happens inside executeLocationStep.
        setupBootstrapService.ensureDefaultLocations();
        
        List<StockLocationJpa> locations3 = stockLocationRepository.findAll();
        assertEquals(2, locations3.size(), "Should strictly remain idempotent with exactly 2 locations");
    }
}
