package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PaymentRequestJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface JpaPaymentRequestRepository extends JpaRepository<PaymentRequestJpa, String> {
    Optional<PaymentRequestJpa> findByIdempotencyKey(String idempotencyKey);
}
