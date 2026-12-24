package ch.sghaier.mystocky.stock.api;

public interface StockEventPort {
    void stockChanged(String productId, String locationCode, double quantity, String operation);
}
