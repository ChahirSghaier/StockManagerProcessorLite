package ch.sghaier.mystocky.returns;

import ch.sghaier.mystocky.returns.api.ReturnStockPort;
import ch.sghaier.mystocky.returns.domain.ReturnOrder;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.domain.ReturnDirection;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.domain.ReturnOrderStatus;
import ch.sghaier.mystocky.returns.internal.InMemoryReturnOrderRepository;
import ch.sghaier.mystocky.returns.internal.InvoiceReturnStockLinkService;
import ch.sghaier.mystocky.returns.internal.ReturnService;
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
@DisplayName("Return Order — reversibility probe over temporal causal reference")
class ReturnOrderReversibilityTest {

    private InMemoryReturnOrderRepository repository;
    private ReturnService returnService;
    private ReturnOrderId customerReturnId;
    private ReturnOrderId vendorReturnId;

    @Mock
    private ReturnStockPort returnStockPort;

    private static final String MOVEMENT_ID = "mov-sale-001";

    @BeforeEach
    void setUp() {
        repository = new InMemoryReturnOrderRepository();
        returnService = new ReturnService(repository, returnStockPort, mock(InvoiceReturnStockLinkService.class));

        List<ReturnOrderLine> lines = List.of(
            new ReturnOrderLine("PROD-001", "UNITE", 5.0, MOVEMENT_ID, "defective"));
        ReturnOrderId custId = returnService.create(ReturnDirection.CUSTOMER_RETURN, "WH-01", lines, "tester");
        customerReturnId = custId;

        List<ReturnOrderLine> vendorLines = List.of(
            new ReturnOrderLine("PROD-002", "KG", 10.0, "mov-purchase-001", "wrong item"));
        ReturnOrderId vendId = returnService.create(ReturnDirection.VENDOR_RETURN, "WH-01", vendorLines, "tester");
        vendorReturnId = vendId;
    }

    @Test
    @DisplayName("Customer return produces IN movement with originType=RETURN")
    void customerReturnWritesInMovement() {
        when(returnStockPort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(ReturnStockPort.MovementResult.success("mov-return-in"));

        returnService.confirm(customerReturnId);
        ReturnService.CompleteResult result = returnService.complete(customerReturnId);

        assertTrue(result.success());
        assertEquals("mov-return-in", result.movementId());
        verify(returnStockPort).writeIn(eq("PROD-001"), eq("WH-01"), eq("UNITE"),
            eq(5.0), anyString(), anyString());
        verify(returnStockPort, never()).writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());

        ReturnOrder ro = repository.findById(customerReturnId);
        assertEquals(ReturnOrderStatus.COMPLETED, ro.status());
        assertNotNull(ro.completedAt());
    }

    @Test
    @DisplayName("Vendor return produces OUT movement with originType=RETURN")
    void vendorReturnWritesOutMovement() {
        when(returnStockPort.writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(ReturnStockPort.MovementResult.success("mov-return-out"));

        returnService.confirm(vendorReturnId);
        ReturnService.CompleteResult result = returnService.complete(vendorReturnId);

        assertTrue(result.success());
        assertEquals("mov-return-out", result.movementId());
        verify(returnStockPort).writeOut(eq("PROD-002"), eq("WH-01"), eq("KG"),
            eq(10.0), anyString(), anyString());
        verify(returnStockPort, never()).writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
    }

    @Test
    @DisplayName("Kernel receives only originType=RETURN — no reverse primitives invoked")
    void kernelSeesOnlyReturnOriginType() {
        when(returnStockPort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(ReturnStockPort.MovementResult.success("mov"));

        returnService.confirm(customerReturnId);
        returnService.complete(customerReturnId);

        verify(returnStockPort).writeIn(eq("PROD-001"), eq("WH-01"), eq("UNITE"),
            eq(5.0), eq("RETURN"), eq(customerReturnId.toString()));
    }

    @Test
    @DisplayName("DRAFT return cannot complete without confirm")
    void cannotCompleteDraft() {
        assertThrows(IllegalStateException.class,
            () -> returnService.complete(customerReturnId),
            "Should reject complete on DRAFT return");
        verify(returnStockPort, never()).writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
        verify(returnStockPort, never()).writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
    }

    @Test
    @DisplayName("Cancelled return cannot complete — stock movement never called")
    void cancelledReturnBlocksMovement() {
        returnService.cancel(customerReturnId);

        assertThrows(IllegalStateException.class,
            () -> returnService.complete(customerReturnId));

        verify(returnStockPort, never()).writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
        verify(returnStockPort, never()).writeOut(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
    }

    @Test
    @DisplayName("Already completed return cannot complete again")
    void cannotRecomplete() {
        when(returnStockPort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(ReturnStockPort.MovementResult.success("mov"));

        returnService.confirm(customerReturnId);
        returnService.complete(customerReturnId);

        assertThrows(IllegalStateException.class,
            () -> returnService.complete(customerReturnId));
    }

    @Test
    @DisplayName("Confirm validates all lines reference an original movement")
    void confirmRejectsMissingOriginalMovement() {
        List<ReturnOrderLine> badLines = List.of(
            new ReturnOrderLine("PROD-003", "UNITE", 1.0, null, "no reference"));
        ReturnOrderId badId = returnService.create(ReturnDirection.CUSTOMER_RETURN, "WH-01", badLines, "tester");

        assertThrows(IllegalStateException.class,
            () -> returnService.confirm(badId),
            "Must reject confirm when a line has no originalMovementId");
    }

    @Test
    @DisplayName("Partial return — quantity less than original, kernel sees normal IN")
    void partialReturnProportionalToOriginal() {
        List<ReturnOrderLine> partialLines = List.of(
            new ReturnOrderLine("PROD-001", "UNITE", 2.0, MOVEMENT_ID, "partial return"));
        ReturnOrderId partialId = returnService.create(ReturnDirection.CUSTOMER_RETURN, "WH-01", partialLines, "tester");

        when(returnStockPort.writeIn(eq("PROD-001"), eq("WH-01"), eq("UNITE"),
            eq(2.0), anyString(), anyString()))
            .thenReturn(ReturnStockPort.MovementResult.success("mov-partial"));

        returnService.confirm(partialId);
        ReturnService.CompleteResult result = returnService.complete(partialId);

        assertTrue(result.success());
        verify(returnStockPort).writeIn(eq("PROD-001"), eq("WH-01"), eq("UNITE"),
            eq(2.0), anyString(), anyString());
    }

    @Test
    @DisplayName("Multi-line return processes all lines")
    void multiLineReturn() {
        List<ReturnOrderLine> multiLines = List.of(
            new ReturnOrderLine("PROD-001", "UNITE", 3.0, "mov-1", "damaged"),
            new ReturnOrderLine("PROD-002", "KG", 5.0, "mov-2", "wrong size"));
        ReturnOrderId multiId = returnService.create(ReturnDirection.CUSTOMER_RETURN, "WH-01", multiLines, "tester");

        when(returnStockPort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(ReturnStockPort.MovementResult.success("mov"));

        returnService.confirm(multiId);
        ReturnService.CompleteResult result = returnService.complete(multiId);

        assertTrue(result.success());
        verify(returnStockPort, times(2)).writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString());
    }

    @Test
    @DisplayName("Movement failure leaves return in CONFIRMED state")
    void movementFailureLeavesConfirmed() {
        when(returnStockPort.writeIn(anyString(), anyString(), anyString(),
            anyDouble(), anyString(), anyString()))
            .thenReturn(ReturnStockPort.MovementResult.failure("Insufficient stock"));

        returnService.confirm(customerReturnId);
        ReturnService.CompleteResult result = returnService.complete(customerReturnId);

        assertFalse(result.success());
        assertTrue(result.errorMessage().contains("Insufficient stock"));

        ReturnOrder ro = repository.findById(customerReturnId);
        assertEquals(ReturnOrderStatus.CONFIRMED, ro.status());
    }

    @Test
    @DisplayName("Causal edge — originalMovementId is stored in line metadata")
    void causalEdgeReferencesPriorMovement() {
        ReturnOrder ro = repository.findById(customerReturnId);
        assertEquals(1, ro.lines().size());
        assertEquals(MOVEMENT_ID, ro.lines().get(0).originalMovementId());
        assertNotNull(ro.lines().get(0).reason());
    }

    @Test
    @DisplayName("Negative quantity is rejected at construction")
    void negativeQuantityRejected() {
        assertThrows(IllegalArgumentException.class,
            () -> new ReturnOrderLine("PROD-001", "UNITE", -1.0, MOVEMENT_ID, "test"));
    }
}
