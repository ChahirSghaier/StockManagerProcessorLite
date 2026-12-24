package ch.sghaier.mystocky.sales.api;

public interface InvoiceReturnLocationPort {
    String resolveCancellationLocation(String locationCode);
}
