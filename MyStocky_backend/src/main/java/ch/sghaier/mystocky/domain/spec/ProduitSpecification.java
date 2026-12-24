package ch.sghaier.mystocky.domain.spec;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;

public class ProduitSpecification {

    public static Specification<ProductJpa> withFilter(ProduitFilter filter) {
        return (root, query, cb) -> {
            if (filter == null) return null;

            List<Predicate> predicates = new ArrayList<>();

            if (filter.categoryId() != null && !filter.categoryId().isBlank()) {
                predicates.add(cb.equal(root.get("categorieId"), filter.categoryId()));
            }

            if (filter.statut() != null && !filter.statut().isBlank()) {
                predicates.add(cb.equal(root.get("statut"), filter.statut()));
            }

            if (filter.search() != null && !filter.search().isBlank()) {
                String like = "%" + filter.search().toLowerCase() + "%";
                predicates.add(cb.or(
                    cb.like(cb.lower(root.get("nom")), like),
                    cb.like(cb.lower(root.get("sku")), like),
                    cb.like(cb.lower(root.get("codeBarres")), like)
                ));
            }

            return predicates.isEmpty() ? null : cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
