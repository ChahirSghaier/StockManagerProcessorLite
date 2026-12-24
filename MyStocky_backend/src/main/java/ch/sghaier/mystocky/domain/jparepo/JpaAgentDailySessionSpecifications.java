package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionSearchRequest;
import jakarta.persistence.criteria.Predicate;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

public final class JpaAgentDailySessionSpecifications {

    private JpaAgentDailySessionSpecifications() {}

    public static Specification<AgentDailySessionJpa> search(AgentDailySessionSearchRequest req) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (req.getAgentId() != null && !req.getAgentId().isBlank()) {
                predicates.add(cb.equal(root.get("agentId"), req.getAgentId().trim()));
            }
            if (req.getStatus() != null) {
                predicates.add(cb.equal(root.get("status"), req.getStatus()));
            }
            if (req.getPresenceStatus() != null && !req.getPresenceStatus().isBlank()) {
                predicates.add(cb.equal(root.get("presenceStatus"), req.getPresenceStatus().trim().toUpperCase()));
            }
            if (req.getDateFrom() != null && req.getDateTo() != null) {
                predicates.add(cb.between(root.get("sessionDate"), req.getDateFrom(), req.getDateTo()));
            } else if (req.getDateFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("sessionDate"), req.getDateFrom()));
            } else if (req.getDateTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("sessionDate"), req.getDateTo()));
            }
            if (predicates.isEmpty()) {
                return cb.conjunction();
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    public static Specification<AgentDailySessionJpa> bySessionDate(LocalDate sessionDate) {
        return (root, query, cb) -> cb.equal(root.get("sessionDate"), sessionDate);
    }

    public static Specification<AgentDailySessionJpa> byStatus(String status) {
        return (root, query, cb) -> cb.equal(root.get("status"), status);
    }

    public static Specification<AgentDailySessionJpa> byPresenceStatus(String presenceStatus) {
        return (root, query, cb) -> cb.equal(root.get("presenceStatus"), presenceStatus);
    }

    public static Specification<AgentDailySessionJpa> openedAtIsNull() {
        return (root, query, cb) -> cb.isNull(root.get("openedAt"));
    }
}
