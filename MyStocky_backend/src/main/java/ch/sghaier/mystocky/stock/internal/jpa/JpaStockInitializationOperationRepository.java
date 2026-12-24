package ch.sghaier.mystocky.stock.internal.jpa;

import org.springframework.data.jpa.repository.JpaRepository;

public interface JpaStockInitializationOperationRepository
        extends JpaRepository<StockInitializationOperationJpa, String> {}
