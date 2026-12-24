package ch.sghaier.mystocky.returns.internal;

import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.domain.ReturnOrderStatus;
import ch.sghaier.mystocky.returns.persistence.JpaReturnOrderLineRepository;
import ch.sghaier.mystocky.returns.persistence.ReturnOrderLineJpa;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InvoiceReturnStockLinkService {
    private final JpaInvoiceReturnRepository invoiceReturnRepository;
    private final JpaReturnOrderLineRepository returnLineRepository;

    public InvoiceReturnStockLinkService(
            JpaInvoiceReturnRepository invoiceReturnRepository,
            JpaReturnOrderLineRepository returnLineRepository) {
        this.invoiceReturnRepository = invoiceReturnRepository;
        this.returnLineRepository = returnLineRepository;
    }

    @Transactional
    public void validateAllocations(List<ReturnOrderLine> lines, String currentOrderId) {
        for (int i = 0; i < lines.size(); i++) {
            ReturnOrderLine line = lines.get(i);
            String sourceId = requireSourceId(line);
            InvoiceReturnJpa source = invoiceReturnRepository.findByReturnIdForUpdate(sourceId)
                    .orElseThrow(() -> new ConflictException("Invoice return source not found: " + sourceId));
            if (Boolean.FALSE.equals(source.getActif())) {
                throw new ConflictException("Invoice return source is inactive: " + sourceId);
            }
            if (!same(source.getProductId(), line.productId()) || !same(source.getUnite(), line.unit())) {
                throw new ConflictException("Stock return product or unit does not match its invoice return source");
            }

            BigDecimal allocated = allocatedQuantity(sourceId, currentOrderId);
            for (int previous = 0; previous < i; previous++) {
                ReturnOrderLine previousLine = lines.get(previous);
                if (sourceId.equals(previousLine.sourceInvoiceReturnId())) {
                    allocated = allocated.add(quantity(previousLine.quantity()));
                }
            }
            BigDecimal requested = quantity(line.quantity());
            if (allocated.add(requested).compareTo(quantity(source.getQuantite())) > 0) {
                throw new ConflictException("Physical stock return exceeds the remaining invoice return quantity: " + sourceId);
            }
        }
    }

    @Transactional
    public void assertFinancialReturnCanBeCancelled(String invoiceReturnId) {
        InvoiceReturnJpa source = invoiceReturnRepository.findByReturnIdForUpdate(invoiceReturnId)
                .orElseThrow(() -> new ConflictException("Invoice return source not found: " + invoiceReturnId));
        if (Boolean.FALSE.equals(source.getActif())) {
            throw new ConflictException("Invoice return source is inactive: " + invoiceReturnId);
        }
        List<ReturnOrderLineJpa> links = returnLineRepository.findBySourceInvoiceReturnId(invoiceReturnId);
        boolean hasPendingOrCompletedStockReturn = links.stream()
                .map(ReturnOrderLineJpa::getReturnOrder)
                .anyMatch(order -> !ReturnOrderStatus.CANCELLED.name().equals(order.getStatus()));
        if (hasPendingOrCompletedStockReturn) {
            throw new ConflictException("Cancel the linked physical stock return before cancelling the invoice return");
        }
    }

    private BigDecimal allocatedQuantity(String sourceId, String currentOrderId) {
        return returnLineRepository.findBySourceInvoiceReturnId(sourceId).stream()
                .filter(line -> currentOrderId == null
                        || !currentOrderId.equals(line.getReturnOrder().getId()))
                .filter(line -> !ReturnOrderStatus.CANCELLED.name().equals(line.getReturnOrder().getStatus()))
                .map(line -> quantity(line.getQuantity()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static String requireSourceId(ReturnOrderLine line) {
        if (line.sourceInvoiceReturnId() == null || line.sourceInvoiceReturnId().isBlank()) {
            throw new ConflictException("Customer stock return must reference its invoice return");
        }
        return line.sourceInvoiceReturnId().trim();
    }

    private static BigDecimal quantity(double quantity) {
        return BigDecimal.valueOf(quantity);
    }

    private static boolean same(String left, String right) {
        return left != null && right != null && left.trim().equalsIgnoreCase(right.trim());
    }
}
