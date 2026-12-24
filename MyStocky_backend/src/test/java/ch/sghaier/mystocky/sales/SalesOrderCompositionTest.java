package ch.sghaier.mystocky.sales;

import ch.sghaier.mystocky.sales.api.ReservationPort;
import ch.sghaier.mystocky.sales.api.SalesStockPort;
import ch.sghaier.mystocky.sales.domain.SalesOrder;
import ch.sghaier.mystocky.sales.domain.SalesOrderId;
import ch.sghaier.mystocky.sales.domain.SalesOrderStatus;
import ch.sghaier.mystocky.sales.internal.InMemorySalesOrderRepository;
import ch.sghaier.mystocky.sales.internal.SalesOrderRepository;
import ch.sghaier.mystocky.sales.internal.SalesOrderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Sales Order — composition test over reservation + OUT movement")
class SalesOrderCompositionTest {

    private SalesOrderRepository repository;
    private SalesOrderService salesOrderService;
    private SalesOrderId soId;
    private static final String RESERVATION_ID = "res-001";

    @Mock private SalesStockPort salesStockPort;
    @Mock private ReservationPort reservationPort;

    @BeforeEach
    void setUp() {
        repository = new InMemorySalesOrderRepository();
        salesOrderService = new SalesOrderService(repository, salesStockPort, reservationPort);

        List<SalesOrderService.LineRequest> lines = List.of(
            new SalesOrderService.LineRequest("PROD-001", "UNITE", 10.0, RESERVATION_ID));
        SalesOrderId id = salesOrderService.create(lines, "tester");
        soId = id;
    }

    @Test
    @DisplayName("Confirm validates reservations exist before allowing fulfillment")
    void confirmValidatesReservations() {
        when(reservationPort.getLocationCode(RESERVATION_ID)).thenReturn("WH-01");

        salesOrderService.confirm(soId);

        SalesOrder so = repository.findById(soId);
        assertEquals(SalesOrderStatus.CONFIRMED, so.status());
    }

    @Test
    @DisplayName("Confirm rejects if reservation not found")
    void confirmRejectsMissingReservation() {
        when(reservationPort.getLocationCode(RESERVATION_ID)).thenReturn(null);

        assertThrows(IllegalStateException.class,
            () -> salesOrderService.confirm(soId),
            "Should reject confirmation when reservation is missing");
    }

    @Test
    @DisplayName("Fulfill consumes reservation then writes OUT movement")
    void fulfillConsumesReservationThenWritesMovement() {
        when(reservationPort.getLocationCode(RESERVATION_ID)).thenReturn("WH-01");
        when(reservationPort.consume(eq(RESERVATION_ID), anyString(), anyString())).thenReturn(true);
        when(salesStockPort.writeOut(eq("PROD-001"), eq("WH-01"), eq("UNITE"),
            eq(10.0), anyString(), anyString()))
            .thenReturn(SalesStockPort.MovementResult.success("mov-001"));

        salesOrderService.confirm(soId);
        SalesOrderService.FulfillResult result = salesOrderService.fulfill(soId);

        assertTrue(result.success());
        assertEquals("mov-001", result.movementId());

        verify(reservationPort).consume(eq(RESERVATION_ID), anyString(), anyString());
        verify(salesStockPort).writeOut(eq("PROD-001"), eq("WH-01"), eq("UNITE"),
            eq(10.0), anyString(), anyString());

        SalesOrder so = repository.findById(soId);
        assertEquals(SalesOrderStatus.FULFILLED, so.status());
        assertNotNull(so.fulfilledAt());
    }

    @Test
    @DisplayName("Reservation consumption failure prevents stock write")
    void reservationFailurePreventsStockWrite() {
        when(reservationPort.getLocationCode(RESERVATION_ID)).thenReturn("WH-01");
        when(reservationPort.consume(eq(RESERVATION_ID), anyString(), anyString())).thenReturn(false);

        salesOrderService.confirm(soId);
        SalesOrderService.FulfillResult result = salesOrderService.fulfill(soId);

        assertFalse(result.success());
        assertTrue(result.errorMessage().contains("Reservation consumption failed"));
        verify(salesStockPort, never()).writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
    }

    @Test
    @DisplayName("Stock write failure after reservation consumption — reserved state is consumed but SO remains CONFIRMED")
    void stockWriteFailureAfterReservation() {
        when(reservationPort.getLocationCode(RESERVATION_ID)).thenReturn("WH-01");
        when(reservationPort.consume(eq(RESERVATION_ID), anyString(), anyString())).thenReturn(true);
        when(salesStockPort.writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(SalesStockPort.MovementResult.failure("Insufficient stock"));

        salesOrderService.confirm(soId);
        SalesOrderService.FulfillResult result = salesOrderService.fulfill(soId);

        assertFalse(result.success());
        assertTrue(result.errorMessage().contains("Insufficient stock"));

        SalesOrder so = repository.findById(soId);
        assertEquals(SalesOrderStatus.CONFIRMED, so.status());
    }

    @Test
    @DisplayName("DRAFT SO cannot be fulfilled")
    void cannotFulfillDraft() {
        assertThrows(IllegalStateException.class,
            () -> salesOrderService.fulfill(soId));
    }

    @Test
    @DisplayName("Cancelled SO cannot be fulfilled")
    void cannotFulfillCancelled() {
        salesOrderService.cancel(soId);
        assertThrows(IllegalStateException.class,
            () -> salesOrderService.fulfill(soId));
    }

    @Test
    @DisplayName("Already fulfilled SO cannot be fulfilled again")
    void cannotReFulfill() {
        when(reservationPort.getLocationCode(RESERVATION_ID)).thenReturn("WH-01");
        when(reservationPort.consume(eq(RESERVATION_ID), anyString(), anyString())).thenReturn(true);
        when(salesStockPort.writeOut(eq("PROD-001"), eq("WH-01"), eq("UNITE"),
            eq(10.0), anyString(), anyString()))
            .thenReturn(SalesStockPort.MovementResult.success("mov-001"));

        salesOrderService.confirm(soId);
        salesOrderService.fulfill(soId);
        assertThrows(IllegalStateException.class,
            () -> salesOrderService.fulfill(soId));
    }

    @Test
    @DisplayName("Multi-line fulfill processes all lines atomically")
    void multiLineFulfill() {
        String res2 = "res-002";
        SalesOrderService.LineRequest line2 = new SalesOrderService.LineRequest("PROD-002", "KG", 5.0, res2);
        SalesOrderId multiId = salesOrderService.create(
            List.of(
                new SalesOrderService.LineRequest("PROD-001", "UNITE", 10.0, RESERVATION_ID),
                line2),
            "tester");

        when(reservationPort.getLocationCode(RESERVATION_ID)).thenReturn("WH-01");
        when(reservationPort.getLocationCode(res2)).thenReturn("WH-01");
        when(reservationPort.consume(anyString(), anyString(), anyString())).thenReturn(true);
        when(salesStockPort.writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(SalesStockPort.MovementResult.success("mov"));

        salesOrderService.confirm(multiId);
        SalesOrderService.FulfillResult result = salesOrderService.fulfill(multiId);

        assertTrue(result.success());
        verify(reservationPort, times(2)).consume(anyString(), anyString(), anyString());
        verify(salesStockPort, times(2)).writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
    }

    @Test
    @DisplayName("Line without reservation is rejected at confirmation")
    void lineWithoutReservationRejected() {
        SalesOrderService.LineRequest noRes = new SalesOrderService.LineRequest("PROD-003", "UNITE", 1.0, null);
        SalesOrderId id = salesOrderService.create(List.of(noRes), "tester");

        assertThrows(IllegalStateException.class,
            () -> salesOrderService.confirm(id),
            "Should reject confirmation when a line has no reservation");
    }
}
