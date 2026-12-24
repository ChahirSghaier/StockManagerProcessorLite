package ch.sghaier.mystocky.inventory.internal.jpa;

import ch.sghaier.mystocky.domain.entity.InventorySessionJpa;
import ch.sghaier.mystocky.domain.entity.InventorySessionLineJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInventorySessionRepository;
import ch.sghaier.mystocky.inventory.domain.session.InventoryScope;
import ch.sghaier.mystocky.inventory.domain.session.InventorySession;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionId;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLine;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLineId;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionLineStatus;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionStatus;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySessionRepository;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class JpaInventorySessionRepositoryAdapter implements InventorySessionRepository {

    private final JpaInventorySessionRepository springRepo;
    private final DefaultLocationResolver defaultLocationResolver;

    @Override
    @Transactional
    public void save(InventorySession session) {
        InventorySessionJpa entity = springRepo.findById(session.getId().value().toString())
            .orElseGet(InventorySessionJpa::new);
        entity.setId(session.getId().value().toString());
        entity.setSessionNumber(session.getSessionNumber());
        entity.setLocationCode(resolveLocationCode(session));
        entity.setScope(session.getScope().name());
        entity.setScopeLocationCode(session.getScopeLocationCode());
        entity.setStatus(session.getStatus().name());
        entity.setStartedAt(toInstant(session.getStartedAt()));
        entity.setCompletedAt(toInstant(session.getCompletedAt()));
        entity.setApprovedAt(toInstant(session.getApprovedAt()));
        entity.setCancelledAt(toInstant(session.getCancelledAt()));
        entity.setCancelReason(session.getCancelReason());
        entity.setClosedAt(toInstant(session.getCompletedAt()));
        entity.setCreatedBy(session.getCreatedBy());
        entity.setTotalExpected(toDouble(session.getTotalExpected()));
        entity.setTotalCounted(toDouble(session.getTotalCounted()));
        entity.setTotalDifference(toDouble(session.getTotalDifference()));
        entity.setNotes(session.getNotes());
        entity.setCreatedAt(toInstant(session.getCreatedAt()));
        entity.setUpdatedAt(toInstant(session.getUpdatedAt()));

        entity.getLines().clear();
        for (InventorySessionLine line : session.getLines()) {
            InventorySessionLineJpa lineEntity = new InventorySessionLineJpa();
            lineEntity.setId(line.getId().value().toString());
            lineEntity.setSession(entity);
            lineEntity.setProductId(line.getProductId());
            lineEntity.setLocationCode(line.getLocationCode());
            lineEntity.setUnit(line.getUnit());
            lineEntity.setExpectedQuantity(toDouble(line.getExpectedQuantity()));
            lineEntity.setCountedQuantity(toDouble(line.getCountedQuantity()));
            lineEntity.setDifference(toDouble(line.getDifference()));
            lineEntity.setSystemQuantity(toDouble(line.getExpectedQuantity()));
            lineEntity.setPhysicalQuantity(toDouble(line.getCountedQuantity()));
            lineEntity.setVariance(toDouble(line.getDifference()));
            lineEntity.setReason(line.getReason());
            lineEntity.setCountedAt(toInstant(line.getCountedAt()));
            lineEntity.setCountedBy(line.getCountedBy());
            lineEntity.setStatus(line.getStatus().name());
            entity.getLines().add(lineEntity);
        }

        springRepo.save(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<InventorySession> findById(InventorySessionId id) {
        return springRepo.findById(id.value().toString())
            .map(this::toDomain);
    }

    @Override
    @Transactional(readOnly = true)
    public List<InventorySession> findAll(int page, int size) {
        return springRepo.findAll(
            org.springframework.data.domain.PageRequest.of(page, size, org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC, "createdAt"))
        ).stream()
            .map(this::toDomain)
            .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public long count() {
        return springRepo.count();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean existsByStatusIn(List<InventorySessionStatus> statuses) {
        List<String> names = statuses.stream().map(Enum::name).toList();
        return springRepo.findAll().stream()
            .anyMatch(e -> names.contains(e.getStatus()));
    }

    private InventorySession toDomain(InventorySessionJpa entity) {
        List<InventorySessionLine> lines = entity.getLines().stream()
            .map(this::toLineDomain)
            .toList();

        return InventorySession.reconstruct(
            InventorySessionId.fromString(entity.getId()),
            entity.getSessionNumber() != null ? entity.getSessionNumber() : entity.getId(),
            InventorySessionStatus.valueOf(entity.getStatus()),
            entity.getScope() != null ? InventoryScope.valueOf(entity.getScope()) : InventoryScope.FULL,
            entity.getScopeLocationCode(),
            entity.getCreatedBy(),
            toLocalDateTime(entity.getStartedAt()),
            toLocalDateTime(entity.getCompletedAt()),
            toLocalDateTime(entity.getApprovedAt()),
            toLocalDateTime(entity.getCancelledAt()),
            entity.getCancelReason(),
            toBigDecimal(entity.getTotalExpected()),
            toBigDecimal(entity.getTotalCounted()),
            toBigDecimal(entity.getTotalDifference()),
            entity.getNotes(),
            new ArrayList<>(lines),
            toLocalDateTime(entity.getCreatedAt()),
            toLocalDateTime(entity.getUpdatedAt())
        );
    }

    private InventorySessionLine toLineDomain(InventorySessionLineJpa le) {
        return InventorySessionLine.reconstruct(
            new InventorySessionLineId(UUID.fromString(le.getId())),
            new InventorySessionId(UUID.fromString(le.getSession().getId())),
            le.getProductId(),
            le.getLocationCode() != null ? le.getLocationCode() : le.getSession().getLocationCode(),
            le.getUnit(),
            toBigDecimal(le.getExpectedQuantity() != null ? le.getExpectedQuantity() : le.getSystemQuantity()),
            toBigDecimal(le.getCountedQuantity() != null ? le.getCountedQuantity() : le.getPhysicalQuantity()),
            toBigDecimal(le.getDifference() != null ? le.getDifference() : le.getVariance()),
            le.getReason(),
            toLocalDateTime(le.getCountedAt()),
            le.getCountedBy(),
            le.getStatus() != null ? InventorySessionLineStatus.valueOf(le.getStatus()) : InventorySessionLineStatus.PENDING
        );
    }

    private String resolveLocationCode(InventorySession session) {
        if (session.getScopeLocationCode() != null) return session.getScopeLocationCode();
        return defaultLocationResolver.getDefaultLocationCode();
    }

    private static Instant toInstant(LocalDateTime ldt) {
        return ldt != null ? ldt.atZone(ZoneId.systemDefault()).toInstant() : null;
    }

    private static LocalDateTime toLocalDateTime(Instant instant) {
        return instant != null ? LocalDateTime.ofInstant(instant, ZoneId.systemDefault()) : null;
    }

    private static Double toDouble(BigDecimal bd) {
        return bd != null ? bd.doubleValue() : null;
    }

    private static BigDecimal toBigDecimal(Double d) {
        return d != null ? BigDecimal.valueOf(d) : BigDecimal.ZERO;
    }
}
