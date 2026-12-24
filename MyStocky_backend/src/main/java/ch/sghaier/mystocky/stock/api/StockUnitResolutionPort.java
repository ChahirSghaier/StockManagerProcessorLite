package ch.sghaier.mystocky.stock.api;

public interface StockUnitResolutionPort {
    ResolvedQuantity resolve(String productId, String requestedUnit, double quantity);

    record ResolvedQuantity(String stockUnit, double stockQuantity, boolean converted) {}
}
