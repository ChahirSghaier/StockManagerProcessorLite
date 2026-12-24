package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.InvoiceSequenceJpa;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface JpaInvoiceSequenceRepository extends JpaRepository<InvoiceSequenceJpa, String> {

    @Override
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<InvoiceSequenceJpa> findById(String id);
}
