package ch.sghaier.mystocky.returns;

import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.internal.InvoiceReturnStockLinkService;
import ch.sghaier.mystocky.returns.persistence.JpaReturnOrderLineRepository;
import ch.sghaier.mystocky.returns.persistence.ReturnOrderJpa;
import ch.sghaier.mystocky.returns.persistence.ReturnOrderLineJpa;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.lenient;

@ExtendWith(MockitoExtension.class)
class InvoiceReturnStockLinkServiceTest {
    private static final String SOURCE_ID = "invoice-return-1";

    @Mock private JpaInvoiceReturnRepository invoiceReturnRepository;
    @Mock private JpaReturnOrderLineRepository returnLineRepository;

    private InvoiceReturnStockLinkService service;
    private InvoiceReturnJpa source;

    @BeforeEach
    void setUp() {
        service = new InvoiceReturnStockLinkService(invoiceReturnRepository, returnLineRepository);
        source = new InvoiceReturnJpa();
        source.setReturnId(SOURCE_ID);
        source.setProductId("product-1");
        source.setUnite("PIECE");
        source.setQuantite(5d);
        source.setActif(true);
        lenient().when(invoiceReturnRepository.findByReturnIdForUpdate(SOURCE_ID)).thenReturn(Optional.of(source));
        lenient().when(returnLineRepository.findBySourceInvoiceReturnId(SOURCE_ID)).thenReturn(List.of());
    }

    @Test
    void allowsPartialPhysicalReceiptWithinRemainingFinancialReturnQuantity() {
        ReturnOrderLine partialLine = linkedLine(3);

        assertDoesNotThrow(() -> service.validateAllocations(List.of(partialLine), null));
    }

    @Test
    void preventsPhysicalReceiptFromExceedingInvoiceReturnQuantityAcrossOrders() {
        ReturnOrderJpa priorOrder = order("prior-order", "CONFIRMED");
        ReturnOrderLineJpa priorLine = linkedJpaLine(priorOrder, 2);
        when(returnLineRepository.findBySourceInvoiceReturnId(SOURCE_ID)).thenReturn(List.of(priorLine));

        assertThrows(ConflictException.class,
                () -> service.validateAllocations(List.of(linkedLine(3.01)), null));
    }

    @Test
    void fiveFinancialUnitsAllowThreePhysicalUnitsButRejectAnotherThree() {
        ReturnOrderJpa priorOrder = order("partial-order", "COMPLETED");
        ReturnOrderLineJpa priorLine = linkedJpaLine(priorOrder, 3);
        when(returnLineRepository.findBySourceInvoiceReturnId(SOURCE_ID)).thenReturn(List.of(priorLine));

        assertDoesNotThrow(() -> service.validateAllocations(List.of(linkedLine(2)), null));
        assertThrows(ConflictException.class,
                () -> service.validateAllocations(List.of(linkedLine(3)), null));
    }

    @Test
    void rejectsPhysicalReceiptAfterFinancialReturnWasCancelled() {
        source.setActif(false);

        assertThrows(ConflictException.class,
                () -> service.validateAllocations(List.of(linkedLine(1)), null));
    }

    @Test
    void preventsCancellingFinancialReturnWhilePhysicalReceiptIsNotCancelled() {
        when(returnLineRepository.findBySourceInvoiceReturnId(SOURCE_ID))
                .thenReturn(List.of(linkedJpaLine(order("physical-order", "COMPLETED"), 5)));

        assertThrows(ConflictException.class, () -> service.assertFinancialReturnCanBeCancelled(SOURCE_ID));
    }

    @Test
    void allowsCancellingFinancialReturnAfterLinkedPhysicalOrderWasCancelled() {
        when(returnLineRepository.findBySourceInvoiceReturnId(SOURCE_ID))
                .thenReturn(List.of(linkedJpaLine(order("physical-order", "CANCELLED"), 5)));

        assertDoesNotThrow(() -> service.assertFinancialReturnCanBeCancelled(SOURCE_ID));
    }

    private static ReturnOrderLine linkedLine(double quantity) {
        return new ReturnOrderLine("product-1", "PIECE", quantity, null, "tested", SOURCE_ID);
    }

    private static ReturnOrderJpa order(String id, String status) {
        ReturnOrderJpa order = new ReturnOrderJpa();
        order.setId(id);
        order.setStatus(status);
        return order;
    }

    private static ReturnOrderLineJpa linkedJpaLine(ReturnOrderJpa order, double quantity) {
        ReturnOrderLineJpa line = new ReturnOrderLineJpa();
        line.setReturnOrder(order);
        line.setSourceInvoiceReturnId(SOURCE_ID);
        line.setQuantity(quantity);
        return line;
    }
}
