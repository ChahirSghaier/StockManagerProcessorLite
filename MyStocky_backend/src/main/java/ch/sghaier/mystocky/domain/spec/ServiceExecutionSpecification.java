package ch.sghaier.mystocky.domain.spec;

import ch.sghaier.mystocky.domain.entity.ServiceExecutionJpa;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

public class ServiceExecutionSpecification {

    public static Specification<ServiceExecutionJpa> withFilter(ServiceExecutionFilter filter) {
        return (root, query, cb) -> {
            if (filter == null) return null;

            List<Predicate> predicates = new ArrayList<>();

            if (filter.status() != null) {
                predicates.add(cb.equal(root.get("status"), filter.status()));
            }

            if (filter.dateFrom() != null && filter.dateTo() != null) {
                predicates.add(cb.between(root.get("createdAt"), filter.dateFrom(), filter.dateTo()));
            } else if (filter.dateFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), filter.dateFrom()));
            } else if (filter.dateTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), filter.dateTo()));
            }

            if (filter.search() != null && !filter.search().isBlank()) {
                String like = "%" + filter.search().toLowerCase() + "%";
                predicates.add(cb.or(
                    cb.like(cb.lower(root.get("id")), like),
                    cb.like(cb.lower(root.get("serviceCode")), like),
                    cb.like(cb.lower(root.get("serviceLabel")), like),
                    cb.like(cb.lower(root.get("invoiceId")), like)
                ));
            }

            return predicates.isEmpty() ? null : cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
