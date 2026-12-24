package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaIntentLogRepository extends JpaRepository<IntentLogJpa, String> {

    Optional<IntentLogJpa> findByCorrelationId(String correlationId);

    Page<IntentLogJpa> findByKind(String kind, Pageable pageable);

    Page<IntentLogJpa> findBySource(String source, Pageable pageable);

    Page<IntentLogJpa> findByUserId(String userId, Pageable pageable);

    Page<IntentLogJpa> findByKindAndEmittedAtBetween(String kind, LocalDateTime start, LocalDateTime end, Pageable pageable);

    List<IntentLogJpa> findByEmittedAtBetweenOrderByEmittedAtDesc(LocalDateTime start, LocalDateTime end);

    @Query("SELECT i FROM IntentLogJpa i ORDER BY i.emittedAt DESC")
    Page<IntentLogJpa> findAllOrderByEmittedAtDesc(Pageable pageable);

    long countByKind(String kind);

    long countBySuccess(boolean success);
}
