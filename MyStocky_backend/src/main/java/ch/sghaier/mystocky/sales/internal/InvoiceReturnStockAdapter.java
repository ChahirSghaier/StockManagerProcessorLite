package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockEntryResponse;
import ch.sghaier.mystocky.dto.stock.StockExitRequest;
import ch.sghaier.mystocky.dto.stock.StockExitResponse;
import ch.sghaier.mystocky.sales.api.InvoiceReturnStockPort;
import org.springframework.stereotype.Component;

@Component
public class InvoiceReturnStockAdapter implements InvoiceReturnStockPort {
    private final StockWorkflowFacade stock;

    public InvoiceReturnStockAdapter(StockWorkflowFacade stock) {
        this.stock = stock;
    }

    @Override
    public String writeEntry(String productId, String locationCode, double quantity, String unit,
                             String reason, String returnId, String notes) {
        StockEntryResponse response = stock.entry(new StockEntryRequest(
                productId, locationCode, quantity, unit, reason, returnId, notes));
        if (response == null || !response.success() || response.movementId() == null
                || response.movementId().isBlank()) {
            throw new IllegalStateException("Invoice return stock ENTRY was not persisted");
        }
        return response.movementId();
    }

    @Override
    public String writeExit(String productId, String locationCode, double quantity, String unit,
                            String reason, String returnId, String notes) {
        StockExitResponse response = stock.exit(new StockExitRequest(
                productId, locationCode, quantity, unit, reason, returnId, notes));
        if (response == null || !response.success() || response.movementId() == null
                || response.movementId().isBlank()) {
            throw new IllegalStateException("Invoice return stock EXIT was not persisted");
        }
        return response.movementId();
    }
}
