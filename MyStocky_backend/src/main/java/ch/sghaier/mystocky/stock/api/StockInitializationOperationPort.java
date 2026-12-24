package ch.sghaier.mystocky.stock.api;

import ch.sghaier.mystocky.stock.domain.StockInitializationOperation;

import java.util.Optional;

public interface StockInitializationOperationPort {
    Optional<StockInitializationOperation> findByRequestKey(String requestKey);

    void save(StockInitializationOperation operation);
}
