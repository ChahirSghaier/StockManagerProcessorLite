package ch.sghaier.mystocky.procurement.application;

public class StockReceiptFailedException extends RuntimeException {
    private static final long serialVersionUID = 1L;

    public StockReceiptFailedException(String message) {
        super(message);
    }
}
