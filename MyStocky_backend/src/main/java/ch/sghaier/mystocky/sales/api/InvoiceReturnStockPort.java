package ch.sghaier.mystocky.sales.api;

public interface InvoiceReturnStockPort {
    String writeEntry(String productId, String locationCode, double quantity, String unit,
                      String reason, String returnId, String notes);

    String writeExit(String productId, String locationCode, double quantity, String unit,
                     String reason, String returnId, String notes);
}
