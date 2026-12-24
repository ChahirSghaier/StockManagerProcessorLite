package ch.sghaier.mystocky.product.application;

import ch.sghaier.mystocky.pricing.api.ProductPricingPort;
import ch.sghaier.mystocky.pricing.api.ProductUnitPricingPort;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.api.ProductAuditPort;
import ch.sghaier.mystocky.product.api.ProductRepositoryPort;
import ch.sghaier.mystocky.product.api.ProductUnitStatePort;
import ch.sghaier.mystocky.product.domain.Packaging;
import ch.sghaier.mystocky.product.domain.PackagingRelation;
import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.ProductIdentity;
import ch.sghaier.mystocky.product.domain.ProductStatus;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.product.domain.UnitHierarchy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ConfigureProductUnitsUseCaseTest {
    @Mock private ProductRepositoryPort products;
    @Mock private ProductPricingPort pricing;
    @Mock private ProductUnitPricingUseCase unitPricing;
    @Mock private ProductUnitStatePort unitState;
    @Mock private ProductAuditPort audit;

    private ConfigureProductUnitsUseCase useCase;
    private Product current;

    @BeforeEach
    void setUp() {
        useCase = new ConfigureProductUnitsUseCase(products, pricing, unitPricing, unitState, audit);
        Unit piece = new Unit("piece");
        Packaging empty = Packaging.empty();
        current = new Product(new ProductId("PRD-1"), new ProductIdentity("SKU-1", "Product", null, "CAT-1", null),
                new ProductStatus(true, "EN_STOCK"), piece, UnitHierarchy.from(piece, empty), empty);
        when(products.findById(current.id())).thenReturn(Optional.of(current));
        lenient().when(unitPricing.read(current.id())).thenReturn(new ProductUnitPricingPort.Snapshot(
                1, 1, "piece", new Currency("TND"), Map.of(), Map.of()));
    }

    @Test
    void permitsChangingBaseUnitWhenNoMovementOrBalanceExists() {
        when(unitState.hasStockMovements(current.id())).thenReturn(false);
        when(unitState.hasStockBalance(current.id())).thenReturn(false);
        stubPricing(Map.of(), Map.of());

        Product updated = useCase.execute(command("kg", List.of(), Map.of(), Map.of()));

        assertEquals("kg", updated.baseUnit().code());
        verify(products).save(updated, "user-1", null, true);
        InOrder order = inOrder(products, unitState);
        order.verify(products).lockForUnitChange(current.id());
        order.verify(products).findById(current.id());
        order.verify(unitState).hasStockBalance(current.id());
        order.verify(unitState).hasStockMovements(current.id());
    }

    @Test
    void rejectsChangingBaseUnitAfterStockMovement() {
        when(unitState.hasStockMovements(current.id())).thenReturn(true);

        assertThrows(IllegalStateException.class, () -> useCase.execute(command("kg", List.of(), Map.of(), Map.of())));
        verify(products, never()).save(any(), anyString(), any(), anyBoolean());
    }

    @Test
    void rejectsChangingBaseUnitWhenBalanceRowExists() {
        when(unitState.hasStockBalance(current.id())).thenReturn(true);

        assertThrows(IllegalStateException.class, () -> useCase.execute(command("kg", List.of(), Map.of(), Map.of())));
        verify(products, never()).save(any(), anyString(), any(), anyBoolean());
        verify(products).lockForUnitChange(current.id());
    }

    @Test
    void addsPackagingWithoutChangingBaseEvenWhenHistoryExists() {
        when(unitState.stockUnits(current.id())).thenReturn(Set.of("piece"));
        stubPricing(Map.of(new Unit("carton"), new BigDecimal("25")), Map.of());

        Product updated = useCase.execute(command("piece", List.of(relation("carton", "piece", "24")),
                Map.of("carton", new BigDecimal("25")), Map.of()));

        assertEquals("piece", updated.baseUnit().code());
        assertEquals(1, updated.packaging().relations().size());
        verify(unitState, never()).hasStockMovements(current.id());
        verify(products).save(updated, "user-1", null, true);
    }

    @Test
    void changingLegacyUnitPriceRequiresExplicitQualificationAndUsesMoneyV2Writer() {
        when(unitState.stockUnits(current.id())).thenReturn(Set.of("piece"));
        stubPricing(Map.of(new Unit("carton"), new BigDecimal("25")), Map.of());
        assertThrows(ch.sghaier.mystocky.exception.ConflictException.class,
                () -> useCase.execute(command("piece", List.of(relation("carton", "piece", "24")),
                        Map.of("carton", new BigDecimal("26")), Map.of(), false)));
        verify(products, never()).save(any(), anyString(), any(), anyBoolean());
        verify(pricing, never()).save(any(), any(), any());

        useCase.execute(command("piece", List.of(relation("carton", "piece", "24")),
                Map.of("carton", new BigDecimal("26")), Map.of(), true));

        verify(unitPricing).replace(current.id(), "piece", Map.of("carton", new BigDecimal("26")), Map.of(), true);
        verify(pricing, never()).save(any(), any(), any());
    }

    @Test
    void rejectsDecimalFactor() {
        assertThrows(IllegalArgumentException.class,
                () -> useCase.execute(command("piece", List.of(relation("carton", "piece", "24.5")), Map.of(), Map.of())));
    }

    @Test
    void rejectsCycle() {
        List<PackagingRelation> cycle = List.of(relation("carton", "piece", "24"), relation("piece", "carton", "1"));
        assertThrows(IllegalArgumentException.class, () -> useCase.execute(command("piece", cycle, Map.of(), Map.of())));
    }

    private ConfigureProductUnitsCommand command(String base, List<PackagingRelation> relations,
                                                 Map<String, BigDecimal> sales, Map<String, BigDecimal> purchases) {
        return command(base, relations, sales, purchases, false);
    }

    private ConfigureProductUnitsCommand command(String base, List<PackagingRelation> relations,
                                                 Map<String, BigDecimal> sales, Map<String, BigDecimal> purchases,
                                                 boolean qualifyLegacyPrices) {
        return new ConfigureProductUnitsCommand(current.id(), base, relations, sales, purchases,
                qualifyLegacyPrices, "user-1");
    }

    private PackagingRelation relation(String parent, String child, String factor) {
        return new PackagingRelation(new Unit(parent), new Unit(child), new BigDecimal(factor));
    }

    private void stubPricing(Map<Unit, BigDecimal> sales, Map<Unit, BigDecimal> purchases) {
        when(pricing.findByProductId(current.id())).thenReturn(
                ProductPricing.legacy("TND", null, new BigDecimal("3.25"),
                        sales, purchases, BigDecimal.ZERO, false));
    }
}
