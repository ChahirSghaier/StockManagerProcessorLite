package ch.sghaier.mystocky.procurement.application;

import ch.sghaier.mystocky.procurement.api.PurchaseOrderDefaultsPort;
import ch.sghaier.mystocky.procurement.api.PurchaseOrderRepositoryPort;
import ch.sghaier.mystocky.procurement.api.SupplierLookupPort;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderStatus;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CreatePurchaseOrderUseCaseTest {
    @Mock private PurchaseOrderRepositoryPort purchaseOrders;
    @Mock private SupplierLookupPort suppliers;
    @Mock private PurchaseOrderDefaultsPort defaults;

    private CreatePurchaseOrderUseCase useCase;
    private SupplierId supplierId;

    @BeforeEach
    void setUp() {
        useCase = new CreatePurchaseOrderUseCase(purchaseOrders, suppliers, defaults);
        supplierId = SupplierId.generate();
    }

    @Test
    void createsDraftWithExplicitCurrencyAndCalculatedPurchaseLine() {
        when(suppliers.findById(supplierId)).thenReturn(new Supplier(supplierId, "Supplier", "SUP"));
        stubRepositoryRoundTrip();

        PurchaseOrder result = useCase.execute(command(" eur "));

        assertNotNull(result.id());
        assertEquals(supplierId, result.supplierId());
        assertEquals("EUR", result.currency());
        assertEquals("STORE-A", result.locationCode());
        assertEquals("admin", result.createdBy());
        assertEquals(PurchaseOrderStatus.DRAFT, result.status());
        assertEquals(1, result.lines().size());
        assertEquals(0, new BigDecimal("100.00").compareTo(result.lines().get(0).unitPriceHT()));
        assertEquals(0, new BigDecimal("1071.00").compareTo(result.lines().get(0).totalTTC()));

        ArgumentCaptor<PurchaseOrder> saved = ArgumentCaptor.forClass(PurchaseOrder.class);
        verify(purchaseOrders).save(saved.capture());
        assertEquals(result.id(), saved.getValue().id());
    }

    @Test
    void defaultsCurrencyFromCompanyWhenRequestOmitsIt() {
        when(suppliers.findById(supplierId)).thenReturn(new Supplier(supplierId, "Supplier", "SUP"));
        when(defaults.companyCurrency()).thenReturn("TND");
        stubRepositoryRoundTrip();

        PurchaseOrder result = useCase.execute(command(null));

        assertEquals("TND", result.currency());
        verify(purchaseOrders).save(any(PurchaseOrder.class));
    }

    @Test
    void rejectsMissingOrInactiveSupplierWithoutWriting() {
        when(suppliers.findById(supplierId)).thenReturn(null);
        assertThrows(IllegalArgumentException.class, () -> useCase.execute(command("TND")));

        Supplier inactive = new Supplier(supplierId, "Supplier", "SUP");
        inactive.deactivate();
        when(suppliers.findById(supplierId)).thenReturn(inactive);
        assertThrows(IllegalStateException.class, () -> useCase.execute(command("TND")));
        verify(purchaseOrders, never()).save(any(PurchaseOrder.class));
    }

    @Test
    void rejectsMalformedExplicitCurrencyWithoutWriting() {
        when(suppliers.findById(supplierId)).thenReturn(new Supplier(supplierId, "Supplier", "SUP"));

        assertThrows(IllegalArgumentException.class, () -> useCase.execute(command("EURL")));

        verify(purchaseOrders, never()).save(any(PurchaseOrder.class));
    }

    @Test
    void rejectsNullCommandSupplierAndLines() {
        assertThrows(IllegalArgumentException.class, () -> useCase.execute(null));
        assertThrows(IllegalArgumentException.class, () -> useCase.execute(
                new CreatePurchaseOrderCommand(null, "STORE-A", "TND", List.of(), "admin")));
        assertThrows(IllegalArgumentException.class, () -> useCase.execute(
                new CreatePurchaseOrderCommand(supplierId, "STORE-A", "TND", null, "admin")));
        verify(purchaseOrders, never()).save(any(PurchaseOrder.class));
    }

    private CreatePurchaseOrderCommand command(String currency) {
        return new CreatePurchaseOrderCommand(
                supplierId,
                "STORE-A",
                currency,
                List.of(new CreatePurchaseOrderCommand.Line(
                        "PROD-1", "CARTON", 10.0, new BigDecimal("100.00"),
                        "PERCENTAGE", new BigDecimal("10.00"), true, new BigDecimal("19.00"))),
                "admin");
    }

    private void stubRepositoryRoundTrip() {
        java.util.concurrent.atomic.AtomicReference<PurchaseOrder> stored =
                new java.util.concurrent.atomic.AtomicReference<>();
        doAnswer(invocation -> {
            stored.set(invocation.getArgument(0));
            return null;
        }).when(purchaseOrders).save(any(PurchaseOrder.class));
        when(purchaseOrders.findById(any())).thenAnswer(invocation -> {
            PurchaseOrder order = stored.get();
            return order != null && order.id().equals(invocation.getArgument(0)) ? order : null;
        });
    }
}
