package ch.sghaier.mystocky.analytics;

import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import java.time.LocalDateTime;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Supplier Delivery Performance — movement-based read model")
class SupplierDeliveryPerformanceServiceTest {

    @Mock
    private JpaStockMovementRepository movementRepository;

    @InjectMocks
    private SupplierDeliveryPerformanceService service;

    @Test
    @DisplayName("Computes per-PO delivery metrics from movements only")
    void computesDeliveryMetricsFromMovements() {
        StockMovementJpa m1 = movement("PO-001", 50.0, LocalDateTime.of(2026, 7, 1, 10, 0));
        StockMovementJpa m2 = movement("PO-001", 30.0, LocalDateTime.of(2026, 7, 3, 14, 0));
        StockMovementJpa m3 = movement("PO-002", 100.0, LocalDateTime.of(2026, 7, 2, 9, 0));

        when(movementRepository.findByOriginType("PURCHASE_RECEIPT")).thenReturn(List.of(m1, m2, m3));

        SupplierDeliveryPerformanceService.DeliveryReport report = service.getDeliveryReport();

        assertEquals(2, report.totalPurchaseOrders());
        assertEquals(3.0 / 2.0, report.averageReceiptsPerPo(), 0.001);

        SupplierDeliveryPerformanceService.PurchaseOrderDelivery po1 = report.deliveries().stream()
            .filter(d -> d.purchaseOrderId().equals("PO-001")).findFirst().orElseThrow();
        assertEquals(2, po1.receiptCount());
        assertEquals(80.0, po1.totalReceivedQuantity(), 0.001);
        assertTrue(po1.hasMultipleReceipts());
        assertEquals(LocalDateTime.of(2026, 7, 1, 10, 0), po1.firstReceipt());
        assertEquals(LocalDateTime.of(2026, 7, 3, 14, 0), po1.lastReceipt());

        SupplierDeliveryPerformanceService.PurchaseOrderDelivery po2 = report.deliveries().stream()
            .filter(d -> d.purchaseOrderId().equals("PO-002")).findFirst().orElseThrow();
        assertEquals(1, po2.receiptCount());
        assertEquals(100.0, po2.totalReceivedQuantity(), 0.001);
        assertFalse(po2.hasMultipleReceipts());
    }

    @Test
    @DisplayName("Returns empty report when no purchase movements exist")
    void emptyWhenNoMovements() {
        when(movementRepository.findByOriginType("PURCHASE_RECEIPT")).thenReturn(List.of());

        SupplierDeliveryPerformanceService.DeliveryReport report = service.getDeliveryReport();

        assertEquals(0, report.totalPurchaseOrders());
        assertTrue(report.deliveries().isEmpty());
        assertEquals(0.0, report.averageReceiptsPerPo(), 0.001);
    }

    @Test
    @DisplayName("Handles movements with null originId")
    void handlesNullOriginId() {
        StockMovementJpa m1 = movement(null, 10.0, LocalDateTime.now());
        when(movementRepository.findByOriginType("PURCHASE_RECEIPT")).thenReturn(List.of(m1));

        SupplierDeliveryPerformanceService.DeliveryReport report = service.getDeliveryReport();

        assertEquals(1, report.totalPurchaseOrders());
        assertEquals("UNKNOWN", report.deliveries().get(0).purchaseOrderId());
    }

    private static StockMovementJpa movement(String originId, double qty, LocalDateTime ts) {
        StockMovementJpa m = new StockMovementJpa();
        m.setOriginType("PURCHASE_RECEIPT");
        m.setOriginId(originId);
        m.setQuantite(qty);
        m.setTimestamp(ts);
        m.setType("IN");
        return m;
    }
}
