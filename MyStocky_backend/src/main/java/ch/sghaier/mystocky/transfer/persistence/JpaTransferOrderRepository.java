package ch.sghaier.mystocky.transfer.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface JpaTransferOrderRepository extends JpaRepository<TransferOrderJpa, String>,
        JpaSpecificationExecutor<TransferOrderJpa> {
}
