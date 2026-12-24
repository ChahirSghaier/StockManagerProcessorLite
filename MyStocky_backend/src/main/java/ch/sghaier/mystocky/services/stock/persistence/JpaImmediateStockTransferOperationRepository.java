package ch.sghaier.mystocky.services.stock.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

public interface JpaImmediateStockTransferOperationRepository
        extends JpaRepository<ImmediateStockTransferOperationJpa, String> {
}
