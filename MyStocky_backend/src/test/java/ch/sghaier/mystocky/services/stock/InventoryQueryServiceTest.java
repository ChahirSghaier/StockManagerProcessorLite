package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.dto.stock.InventoryLineResponse;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InventoryQueryServiceTest {

    @Mock
    private JpaStockLocationRepository stockLocationRepository;
    @Mock
    private JpaStockBalanceRepository stockBalanceRepository;
    @Mock
    private ProductJsonParser productJsonParser;

    @InjectMocks
    private InventoryQueryService inventoryQueryService;

    @Test
    void getInventoryShouldReturnLines() {
        StockLocationJpa loc = createLocation("RESERVE");
        ProductJpa product = createProduct("p-1", "SKU-001", "piece");
        StockBalanceJpa balance = new StockBalanceJpa();
        balance.setProduct(product);
        balance.setLocation(loc);
        balance.setCurrentQuantity(10.0);

        when(stockLocationRepository.findByCode("RESERVE")).thenReturn(Optional.of(loc));
        when(stockBalanceRepository.findByLocationCode("RESERVE")).thenReturn(List.of(balance));
        when(productJsonParser.parseStock(product)).thenReturn(Map.of("piece",
                StockInfo.builder().unite("piece").build()));

        List<InventoryLineResponse> lines = inventoryQueryService.getInventory("RESERVE");

        assertEquals(1, lines.size());
        assertEquals("p-1", lines.get(0).getProductId());
        assertEquals("SKU-001", lines.get(0).getSku());
        assertEquals(0, BigDecimal.valueOf(10).compareTo(lines.get(0).getExpectedQuantity()));
        assertEquals("piece", lines.get(0).getUnit());
    }

    @Test
    void getInventoryShouldThrowWhenLocationNotFound() {
        when(stockLocationRepository.findByCode("UNKNOWN")).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> inventoryQueryService.getInventory("UNKNOWN"));
    }

    private StockLocationJpa createLocation(String code) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId("loc-" + code);
        loc.setCode(code);
        loc.setLabel(code);
        loc.setActive(true);
        return loc;
    }

    private ProductJpa createProduct(String id, String sku, String unit) {
        ProductJpa p = new ProductJpa();
        p.setId(id);
        p.setSku(sku);
        p.setNom("Product " + sku);
        p.setActif(true);
        return p;
    }
}
