package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.sales.api.InvoiceReturnLocationPort;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import org.springframework.stereotype.Component;

@Component
public class InvoiceReturnLocationAdapter implements InvoiceReturnLocationPort {
    private final SalesStockLocationResolver locations;

    public InvoiceReturnLocationAdapter(SalesStockLocationResolver locations) {
        this.locations = locations;
    }

    @Override
    public String resolveCancellationLocation(String locationCode) {
        return locations.resolveToStorageArea(locationCode);
    }
}
