package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.ProductUnitThresholdRepository;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StockServiceBatchTest {

    @Mock
    private JpaProductRepository jpaProductRepository;
    @Mock
    private JpaStockBalanceRepository stockBalanceRepository;
    @Mock
    private JpaStockLocationRepository jpaStockLocationRepository;
    @Mock
    private StockWriteService stockWriteService;
    @Mock
    private NotificationService notificationService;
    @Mock
    private StockThresholdPolicy thresholdPolicy;
    @Mock
    private StockMetricsCalculator stockMetricsCalculator;
    private StockUnitConverter stockUnitConverter = new StockUnitConverter();
    @Mock
    private CurrentUserProvider currentUserProvider;
    @Mock
    private AgentDailySessionService dailySessionService;
    @Mock
    private ProductUnitThresholdRepository thresholdRepository;
    @Mock
    private StockInfoAggregator stockInfoAggregator;
    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    private ProductJsonParser productJsonParser;

    private StockCommandService stockService;

    @BeforeEach
    void setUp() {
        productJsonParser = new ProductJsonParser(objectMapper, stockInfoAggregator);
        lenient().when(thresholdRepository.findByProduct_IdAndUnit(any(), any())).thenReturn(Optional.empty());
        lenient().when(jpaStockLocationRepository.existsByCode(anyString())).thenReturn(true);
        var stockLocationGuard = new StockLocationGuard(jpaStockLocationRepository);
        var deltaService = new StockDeltaCommandService(
                jpaProductRepository, stockBalanceRepository, stockWriteService,
                thresholdPolicy, stockMetricsCalculator, stockUnitConverter,
                productJsonParser, notificationService, thresholdRepository, stockLocationGuard
        );
        var lifecycleService = new StockLifecycleCommandService(
                deltaService, stockUnitConverter, thresholdPolicy,
                stockMetricsCalculator, currentUserProvider, dailySessionService,
                productJsonParser, thresholdRepository, stockLocationGuard
        );
        stockService = new StockCommandService(lifecycleService, deltaService);
    }

    @Test
    void decrementStockBatchShouldFailBeforeAnyMutationWhenOneLineIsInsufficient() {
        ProductJpa p1 = buildProductJpa("p-1", "l", new BigDecimal("10"));
        ProductJpa p2 = buildProductJpa("p-2", "kg", new BigDecimal("1"));

        when(jpaProductRepository.findAllById(any())).thenReturn(List.of(p1, p2));

        List<IStockService.StockDecrementLine> lines = List.of(
                new IStockService.StockDecrementLine("p-1", "l", new BigDecimal("2")),
                new IStockService.StockDecrementLine("p-2", "kg", new BigDecimal("5"))
        );

        assertThrows(IllegalStateException.class, () -> stockService.decrementStockBatch(lines, "user-1"));

        verify(jpaProductRepository, never()).saveAll(anyList());
        verify(stockWriteService, never()).writeStockChange(any());
    }

    @Test
    void decrementStockBatchShouldRejectUnknownExplicitLocationBeforeAnyMutation() {
        ProductJpa p1 = buildProductJpa("p-1", "l", new BigDecimal("10"));

        when(jpaProductRepository.findAllById(any())).thenReturn(List.of(p1));
        when(jpaStockLocationRepository.existsByCode("ENTREPOT_A")).thenReturn(false);

        List<IStockService.StockDecrementLine> lines = List.of(
                new IStockService.StockDecrementLine("p-1", "l", new BigDecimal("2"), "ENTREPOT_A",
                        null, null, null, null, null, null, null)
        );

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> stockService.decrementStockBatch(lines, "user-1"));
        assertTrue(ex.getMessage().contains("ENTREPOT_A"));

        verify(jpaProductRepository, never()).saveAll(anyList());
        verify(stockWriteService, never()).writeStockChange(any());
    }

    @Test
    void decrementStockBatchShouldApplyAllLinesWhenValid() {
        ProductJpa p1 = buildProductJpa("p-1", "l", new BigDecimal("10"));
        ProductJpa p2 = buildProductJpa("p-2", "kg", new BigDecimal("3"));

        when(jpaProductRepository.findAllById(any())).thenReturn(List.of(p1, p2));

        List<IStockService.StockDecrementLine> lines = List.of(
                new IStockService.StockDecrementLine("p-1", "l", new BigDecimal("2")),
                new IStockService.StockDecrementLine("p-2", "kg", new BigDecimal("1"))
        );

        stockService.decrementStockBatch(lines, "user-1");

        verify(stockWriteService, atLeastOnce()).writeStockChange(any());
    }

    @Test
    void decrementStockBatchShouldResolveUnitCaseInsensitive() {
        ProductJpa produit = buildProductJpa("p-1", "l", new BigDecimal("10"));
        when(jpaProductRepository.findAllById(any())).thenReturn(List.of(produit));

        List<IStockService.StockDecrementLine> lines = List.of(
                new IStockService.StockDecrementLine("p-1", "L", new BigDecimal("4"))
        );

        stockService.decrementStockBatch(lines, "user-1");

        verify(stockWriteService, atLeastOnce()).writeStockChange(any());
    }

    @Test
    void decrementStockBatchShouldReturnReadableErrorWhenUnitNotFound() {
        ProductJpa produit = buildProductJpa("p-1", "kg", new BigDecimal("10"));
        when(jpaProductRepository.findAllById(any())).thenReturn(List.of(produit));

        List<IStockService.StockDecrementLine> lines = List.of(
                new IStockService.StockDecrementLine("p-1", "l", new BigDecimal("1"))
        );

        NotFoundException ex = assertThrows(NotFoundException.class, () -> stockService.decrementStockBatch(lines, "user-1"));

        assertTrue(ex.getMessage().contains("Unites disponibles"));
        assertTrue(ex.getMessage().contains("kg"));
    }


    @Test
    void adjustStockShouldResolveUnitCaseInsensitiveWithoutCreatingDuplicateUnit() {
        ProductJpa jpa = buildProductJpa("p-3", "l", new BigDecimal("10"));
        stockService.adjustStock(
                jpa,
                ch.sghaier.mystocky.dto.produit.AdjustStockRequest.builder()
                        .unite("L")
                        .quantiteDelta(new BigDecimal("-2"))
                        .operationType("OUT")
                        .build(),
                "user-1"
        );

        Map<String, StockInfo> stock = productJsonParser.parseStock(jpa);
        assertNotNull(stock.get("l"));
        assertEquals(0, stock.get("l").getQuantiteActuelle().compareTo(new BigDecimal("8")));
        assertFalse(stock.containsKey("L"));
    }

    @Test
    void adjustStockShouldRejectOutOperationWhenUnitDoesNotExist() {
        ProductJpa jpa = buildProductJpa("p-4", "kg", new BigDecimal("10"));

        NotFoundException ex = assertThrows(
                NotFoundException.class,
                () -> stockService.adjustStock(
                        jpa,
                        ch.sghaier.mystocky.dto.produit.AdjustStockRequest.builder()
                                .unite("l")
                                .quantiteDelta(new BigDecimal("-1"))
                                .operationType("OUT")
                                .build(),
                        "user-1"
                )
        );

        assertTrue(ex.getMessage().contains("Unites disponibles"));
    }

    @Test
    void decrementStockBatchShouldConvertCompositeUnitToExistingStockUnit() {
        ProductJpa produit = buildProductJpaWithUnitSystem("p-5", "piece", new BigDecimal("240"));
        when(jpaProductRepository.findAllById(any())).thenReturn(List.of(produit));

        List<IStockService.StockDecrementLine> lines = List.of(
                new IStockService.StockDecrementLine("p-5", "carton", new BigDecimal("2"))
        );

        stockService.decrementStockBatch(lines, "user-1");

        verify(stockWriteService, atLeastOnce()).writeStockChange(any());
    }

    @Test
    void adjustStockShouldConvertCompositeUnitWithoutCreatingStaticStockKey() {
        ProductJpa jpa = buildProductJpaWithUnitSystem("p-6", "piece", new BigDecimal("120"));

        stockService.adjustStock(
                jpa,
                ch.sghaier.mystocky.dto.produit.AdjustStockRequest.builder()
                        .unite("carton")
                        .quantiteDelta(new BigDecimal("-2"))
                        .operationType("OUT")
                        .build(),
                "user-1"
        );

        Map<String, StockInfo> stock = productJsonParser.parseStock(jpa);
        assertEquals(0, stock.get("piece").getQuantiteActuelle().compareTo(new BigDecimal("72.000000")));
        assertFalse(stock.containsKey("carton"));
    }

    @Test
    void adjustTransferShouldRejectSameSourceAndDestinationBeforeAnyMutation() {
        ProductJpa jpa = buildProductJpa("p-7", "l", new BigDecimal("10"));

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> stockService.adjustStock(
                        jpa,
                        ch.sghaier.mystocky.dto.produit.AdjustStockRequest.builder()
                                .unite("l")
                                .quantiteTransfert(new BigDecimal("3"))
                                .localisation("MAGASIN")
                                .destination("MAGASIN")
                                .build(),
                        "user-1"
                ));
        assertTrue(ex.getMessage().contains("different"));

        verify(stockWriteService, never()).writeStockChange(any());
    }

    private ProductJpa buildProductJpaWithUnitSystem(String id, String unite, BigDecimal quantite) {
        try {
            ProductJpa jpa = buildProductJpa(id, unite, quantite);
            Map<String, Object> attributs = new HashMap<>();
            attributs.put("unitSystem", Map.of(
                    "baseUnit", "piece",
                    "rules", List.of(
                            Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24),
                            Map.of("fromUnit", "palette", "toUnit", "carton", "factor", 50)
                    )
            ));
            jpa.setAttributs(objectMapper.writeValueAsString(attributs));
            return jpa;
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    private ProductJpa buildProductJpa(String id, String unite, BigDecimal quantite) {
        try {
            StockInfo info = new StockInfo();
            info.setUnite(unite);
            info.setQuantiteActuelle(quantite);
            Map<String, StockInfo> stock = new HashMap<>();
            stock.put(unite, info);

            ProductJpa jpa = new ProductJpa();
            jpa.setId(id);
            jpa.setSku("SKU-" + id);
            jpa.setActif(true);
            jpa.setAttributs("{}");
            jpa.setBaseUnit(unite);
            when(stockInfoAggregator.buildStockForProduct(jpa)).thenReturn(stock);
            return jpa;
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
