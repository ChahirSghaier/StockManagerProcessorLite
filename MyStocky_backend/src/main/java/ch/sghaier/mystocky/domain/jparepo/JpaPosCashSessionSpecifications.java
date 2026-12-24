package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PosCashSessionJpa;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

/**
 * JPA Specifications for PosCashSession queries.
 */
public final class JpaPosCashSessionSpecifications {

    private JpaPosCashSessionSpecifications() {}

    public static Specification<PosCashSessionJpa> hasAgentId(String agentId) {
        return (root, query, cb) ->
                cb.equal(root.get("agentId"), agentId.trim());
    }

    public static Specification<PosCashSessionJpa> hasCashRegister(String cashRegisterId) {
        return (root, query, cb) -> {
            String normalized = cashRegisterId.trim();
            return cb.or(
                    cb.equal(root.get("cashRegisterId"), normalized),
                    cb.equal(root.get("cashRegisterCode"), normalized.toUpperCase())
            );
        };
    }

    public static Specification<PosCashSessionJpa> hasStatus(String status) {
        return (root, query, cb) ->
                cb.equal(root.get("status"), status.trim().toUpperCase());
    }

    public static Specification<PosCashSessionJpa> openedAfter(LocalDate dateDebut) {
        return (root, query, cb) ->
                cb.greaterThanOrEqualTo(root.get("openedAt"), dateDebut.atStartOfDay());
    }

    public static Specification<PosCashSessionJpa> openedBefore(LocalDate dateFin) {
        return (root, query, cb) ->
                cb.lessThanOrEqualTo(root.get("openedAt"), LocalDateTime.of(dateFin, LocalTime.MAX));
    }

    public static Specification<PosCashSessionJpa> buildSearch(
            String agentId,
            String cashRegisterId,
            String status,
            LocalDate dateDebut,
            LocalDate dateFin
    ) {
        Specification<PosCashSessionJpa> spec = Specification.where(null);

        if (agentId != null && !agentId.isBlank()) {
            spec = spec.and(hasAgentId(agentId));
        }
        if (cashRegisterId != null && !cashRegisterId.isBlank()) {
            spec = spec.and(hasCashRegister(cashRegisterId));
        }
        if (status != null && !status.isBlank()) {
            spec = spec.and(hasStatus(status));
        }
        if (dateDebut != null) {
            spec = spec.and(openedAfter(dateDebut));
        }
        if (dateFin != null) {
            spec = spec.and(openedBefore(dateFin));
        }

        return spec;
    }
}
