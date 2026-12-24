package ch.sghaier.mystocky.procurement.application;

import ch.sghaier.mystocky.procurement.api.PurchaseOrderDefaultsPort;
import ch.sghaier.mystocky.procurement.api.PurchaseOrderRepositoryPort;
import ch.sghaier.mystocky.procurement.api.SupplierLookupPort;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLine;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLineStatus;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Slf4j
public class CreatePurchaseOrderUseCase {
    private final PurchaseOrderRepositoryPort purchaseOrders;
    private final SupplierLookupPort suppliers;
    private final PurchaseOrderDefaultsPort defaults;

    public CreatePurchaseOrderUseCase(PurchaseOrderRepositoryPort purchaseOrders,
                                      SupplierLookupPort suppliers,
                                      PurchaseOrderDefaultsPort defaults) {
        this.purchaseOrders = purchaseOrders;
        this.suppliers = suppliers;
        this.defaults = defaults;
    }

    @Transactional
    public PurchaseOrder execute(CreatePurchaseOrderCommand command) {
        if (command == null) throw new IllegalArgumentException("Purchase order command is required");
        if (command.supplierId() == null) throw new IllegalArgumentException("Supplier is required");
        if (command.lines() == null) throw new IllegalArgumentException("Purchase order lines are required");

        Supplier supplier = suppliers.findById(command.supplierId());
        if (supplier == null) throw new IllegalArgumentException("Supplier not found: " + command.supplierId());
        if (!supplier.active()) throw new IllegalStateException("Supplier is inactive: " + command.supplierId());

        String resolvedCurrency = resolveCurrency(command.currency());
        List<PurchaseOrderLine> lines = command.lines().stream()
                .map(line -> PurchaseOrderLine.calculated(
                        line.productId(),
                        line.unit(),
                        line.quantity(),
                        line.unitPriceHT(),
                        line.discountType(),
                        line.discountValue(),
                        Boolean.TRUE.equals(line.vatApplicable()),
                        line.vatRate(),
                        PurchaseOrderLineStatus.PENDING
                ))
                .toList();

        PurchaseOrder order = new PurchaseOrder(
                PurchaseOrderId.generate(),
                command.supplierId(),
                command.locationCode(),
                resolvedCurrency,
                lines,
                command.createdBy()
        );
        purchaseOrders.save(order);

        log.info("[PO] Created id={} supplier={} location={} currency={} lines={} by={}",
                order.id(), command.supplierId(), command.locationCode(), resolvedCurrency, lines.size(), command.createdBy());
        PurchaseOrder persisted = purchaseOrders.findById(order.id());
        if (persisted == null) throw new IllegalStateException("Purchase order was not persisted: " + order.id());
        return persisted;
    }

    private String resolveCurrency(String currency) {
        if (currency == null || currency.isBlank()) return defaults.companyCurrency();
        String normalized = currency.trim().toUpperCase();
        if (!normalized.matches("[A-Z]{3}")) {
            throw new IllegalArgumentException("Unsupported currency: " + currency);
        }
        return normalized;
    }
}
