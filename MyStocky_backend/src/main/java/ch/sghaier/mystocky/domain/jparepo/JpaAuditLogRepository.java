package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface JpaAuditLogRepository extends JpaRepository<AuditLogJpa, String>, JpaSpecificationExecutor<AuditLogJpa> {

    @Query("SELECT a FROM AuditLogJpa a ORDER BY a.timestamp DESC")
    List<AuditLogJpa> findTop(Pageable pageable);

    List<AuditLogJpa> findByTimestampBetweenOrderByTimestampDesc(LocalDateTime start, LocalDateTime end);
}
