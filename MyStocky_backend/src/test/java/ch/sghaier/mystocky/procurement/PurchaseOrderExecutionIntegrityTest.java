package ch.sghaier.mystocky.procurement;

import ch.sghaier.mystocky.procurement.api.ReceivingLocationPort;
import ch.sghaier.mystocky.procurement.api.StockWritePort;
import ch.sghaier.mystocky.procurement.application.ReceivePurchaseOrderLineCommand;
import ch.sghaier.mystocky.procurement.application.ReceivePurchaseOrderLineResult;
import ch.sghaier.mystocky.procurement.application.ReceivePurchaseOrderLineUseCase;
import ch.sghaier.mystocky.procurement.application.StockReceiptFailedException;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLine;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderStatus;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.internal.InMemoryPurchaseOrderRepository;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("PO → Partial Receipt → Cancellation (execution integrity)")
class PurchaseOrderExecutionIntegrityTest {

    private InMemoryPurchaseOrderRepository repository;
    private ReceivePurchaseOrderLineUseCase receiving;
    private PurchaseOrderId poId;

    @Mock private StockWritePort stockWritePort;
    @Mock private ReceivingLocationPort receivingLocationPort;

    @BeforeEach
    void setUp() {
        repository = new InMemoryPurchaseOrderRepository();
        receiving = new ReceivePurchaseOrderLineUseCase(repository, receivingLocationPort, stockWritePort);
        lenient().doNothing().when(receivingLocationPort).validateForReceiving("WH-01");

        SupplierId supplierId = SupplierId.generate();
        List<PurchaseOrderLine> lines = List.of(
                new PurchaseOrderLine("PROD-001", "UNITE", 100.0, new BigDecimal("12.50")),
                new PurchaseOrderLine("PROD-002", "UNITE", 50.0, new BigDecimal("8.00")));
        PurchaseOrder po = new PurchaseOrder(PurchaseOrderId.generate(), supplierId, "WH-01", "TND", lines, "tester");
        po.submit();
        po.approve();
        poId = po.id();
        repository.save(po);
    }

    @Test
    @DisplayName("A. Partial receipt transitions PO to RECEIVING, updates line to PARTIAL")
    void partialReceiptTransitionsState() {
        when(stockWritePort.recordReceipt(anyString(), anyString(), anyString(), anyDouble(), anyString(), anyString()))
                .thenReturn(StockWritePort.ReceiptResult.success("mov-001"));

        var result = receive(0, 30.0);

        assertEquals("mov-001", result.movementId());
        PurchaseOrder po = repository.findById(poId);
        assertEquals(PurchaseOrderStatus.RECEIVING, po.status());
        assertEquals(30.0, po.lines().get(0).receivedQuantity());
        assertEquals(70.0, po.lines().get(0).remainingQuantity());
        assertSame(ch.sghaier.mystocky.procurement.domain.PurchaseOrderLineStatus.PARTIAL,
                po.lines().get(0).status());
        assertSame(ch.sghaier.mystocky.procurement.domain.PurchaseOrderLineStatus.PENDING,
                po.lines().get(1).status());
        verify(receivingLocationPort).validateForReceiving("WH-01");
        verify(stockWritePort).recordReceipt("PROD-001", "WH-01", "UNITE", 30.0,
                "PURCHASE_ORDER", poId.toString());
    }

    @Test
    @DisplayName("B. Cancelling mid-receiving blocks further receipts")
    void cancelBlocksFurtherReceiving() {
        when(stockWritePort.recordReceipt(anyString(), anyString(), anyString(), anyDouble(), anyString(), anyString()))
                .thenReturn(StockWritePort.ReceiptResult.success("mov-001"));

        receive(0, 30.0);
        PurchaseOrder po = repository.findById(poId);
        po.cancel();
        repository.save(po);

        assertThrows(IllegalStateException.class, () -> receive(0, 20.0));
        verify(stockWritePort, org.mockito.Mockito.times(1)).recordReceipt(
                anyString(), anyString(), anyString(), anyDouble(), anyString(), anyString());
    }

    @Test
    @DisplayName("C. Receipt request after cancellation is rejected before touching stock")
    void receiptAfterCancellationNeverReachesStockPort() {
        PurchaseOrder po = repository.findById(poId);
        po.cancel();
        repository.save(po);

        assertThrows(IllegalStateException.class, () -> receive(0, 10.0));
        verifyNoInteractions(stockWritePort, receivingLocationPort);
    }

    @Test
    @DisplayName("Full receipt of remaining quantity transitions PO to CLOSED")
    void fullReceiptClosesPO() {
        when(stockWritePort.recordReceipt(anyString(), anyString(), anyString(), anyDouble(), anyString(), anyString()))
                .thenReturn(StockWritePort.ReceiptResult.success("mov-001"));

        receive(0, 100.0);
        receive(1, 50.0);

        PurchaseOrder po = repository.findById(poId);
        assertEquals(PurchaseOrderStatus.CLOSED, po.status());
        assertTrue(po.lines().stream().allMatch(
                l -> l.status() == ch.sghaier.mystocky.procurement.domain.PurchaseOrderLineStatus.COMPLETE));
    }

    @Test
    @DisplayName("Received quantity never exceeds ordered quantity")
    void cannotReceiveMoreThanOrdered() {
        assertThrows(IllegalArgumentException.class, () -> receive(0, 150.0));
        verifyNoInteractions(stockWritePort, receivingLocationPort);
    }

    @Test
    @DisplayName("Non-positive quantity and invalid line are rejected before location or stock")
    void invalidReceiptInputDoesNotReachPorts() {
        assertThrows(IllegalArgumentException.class, () -> receive(0, 0.0));
        assertThrows(IllegalArgumentException.class, () -> receive(0, -1.0));
        assertThrows(IllegalArgumentException.class, () -> receive(2, 1.0));
        verifyNoInteractions(stockWritePort, receivingLocationPort);
    }

    @Test
    @DisplayName("Stock port failure is explicit and does not mutate the order")
    void stockFailureDoesNotMutateOrder() {
        when(stockWritePort.recordReceipt(anyString(), anyString(), anyString(), anyDouble(), anyString(), anyString()))
                .thenReturn(StockWritePort.ReceiptResult.failure("stock write rejected"));

        StockReceiptFailedException failure = assertThrows(
                StockReceiptFailedException.class, () -> receive(0, 10.0));

        assertEquals("stock write rejected", failure.getMessage());
        assertEquals(PurchaseOrderStatus.APPROVED, repository.findById(poId).status());
        assertEquals(0.0, repository.findById(poId).lines().get(0).receivedQuantity());
    }

    @Test
    @DisplayName("An invalid receiving location prevents stock mutation")
    void invalidLocationPreventsStockMutation() {
        org.mockito.Mockito.doThrow(new IllegalArgumentException("Location is not a storage area"))
                .when(receivingLocationPort).validateForReceiving("WH-01");

        assertThrows(IllegalArgumentException.class, () -> receive(0, 10.0));
        verifyNoInteractions(stockWritePort);
        assertEquals(PurchaseOrderStatus.APPROVED, repository.findById(poId).status());
    }

    @Test
    @DisplayName("DRAFT PO with no lines cannot be submitted")
    void cannotSubmitEmptyPO() {
        PurchaseOrder empty = new PurchaseOrder(PurchaseOrderId.generate(),
                SupplierId.generate(), "WH-01", "TND", List.of(), "tester");
        assertThrows(IllegalStateException.class, empty::submit);
    }

    private ReceivePurchaseOrderLineResult receive(int lineIndex, double quantity) {
        return receiving.execute(new ReceivePurchaseOrderLineCommand(poId, lineIndex, quantity));
    }
}
