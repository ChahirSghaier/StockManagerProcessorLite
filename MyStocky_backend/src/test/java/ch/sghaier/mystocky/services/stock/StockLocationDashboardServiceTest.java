package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.dto.stock.WarehouseSummaryResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StockLocationDashboardServiceTest {

    @Mock
    private JpaStockLocationRepository stockLocationRepository;
    @Mock
    private JpaStockBalanceRepository stockBalanceRepository;

    @InjectMocks
    private StockLocationDashboardService dashboardService;

    @Test
    void getWarehouseSummaryShouldReturnAggregatedLocations() {
        StockLocationJpa rootLoc = createLocation("root-1", "MAG", "Magasin Principal");
        StockLocationJpa loc1 = createLocation("l1", "RESERVE", "Reserve");
        StockLocationJpa loc2 = createLocation("l2", "RAYON-A", "Rayon A");
        StockBalanceJpa b1 = createBalance("p-1", 50.0, 0);
        StockBalanceJpa b2 = createBalance("p-2", 30.0, 0);

        when(stockLocationRepository.findByCode("MAG")).thenReturn(Optional.of(rootLoc));
        when(stockLocationRepository.findByParent_Code("MAG")).thenReturn(List.of(loc1, loc2));
        when(stockBalanceRepository.findByLocationCode("RESERVE")).thenReturn(List.of(b1));
        when(stockBalanceRepository.findByLocationCode("RAYON-A")).thenReturn(List.of(b2));

        WarehouseSummaryResponse result = dashboardService.getWarehouseSummary("MAG");

        assertEquals("MAG", result.getWarehouse());
        assertEquals("Magasin Principal", result.getLabel());
        assertEquals(2, result.getLocations().size());
        assertEquals(50.0, result.getLocations().get(0).getQuantity(), 0.001);
        assertEquals(30.0, result.getLocations().get(1).getQuantity(), 0.001);
    }

    private StockLocationJpa createLocation(String id, String code, String label) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(id);
        loc.setCode(code);
        loc.setLabel(label);
        loc.setActive(true);
        return loc;
    }

    private StockBalanceJpa createBalance(String productId, double qty, double reserved) {
        ProductJpa p = createProduct(productId, "SKU-" + productId, "Product " + productId);
        return createBalanceWithProduct(p, qty, reserved);
    }

    private StockBalanceJpa createBalanceWithProduct(ProductJpa product, double qty, double reserved) {
        StockBalanceJpa b = new StockBalanceJpa();
        b.setProduct(product);
        b.setCurrentQuantity(qty);
        b.setReservedQuantity(reserved);
        return b;
    }

    private ProductJpa createProduct(String id, String sku, String nom) {
        ProductJpa p = new ProductJpa();
        p.setId(id);
        p.setSku(sku);
        p.setNom(nom);
        p.setActif(true);
        return p;
    }
}
