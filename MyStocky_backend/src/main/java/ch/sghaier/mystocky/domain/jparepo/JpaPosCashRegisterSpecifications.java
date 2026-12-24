package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.PosCashRegisterJpa;
import org.springframework.data.jpa.domain.Specification;

import java.util.Locale;

/**
 * JPA Specifications for PosCashRegister queries.
 */
public final class JpaPosCashRegisterSpecifications {

    private JpaPosCashRegisterSpecifications() {}

    public static Specification<PosCashRegisterJpa> hasStatus(String status) {
        return (root, query, cb) ->
                cb.equal(root.get("status"), status.trim().toUpperCase(Locale.ROOT));
    }

    public static Specification<PosCashRegisterJpa> hasSiteId(String siteId) {
        return (root, query, cb) ->
                cb.equal(root.get("siteId"), siteId.trim());
    }

    public static Specification<PosCashRegisterJpa> searchByCodeOrName(String search) {
        return (root, query, cb) -> {
            String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            return cb.or(
                    cb.like(cb.lower(root.get("code")), pattern),
                    cb.like(cb.lower(root.get("name")), pattern)
            );
        };
    }

    public static Specification<PosCashRegisterJpa> buildSearch(String status, String siteId, String search) {
        Specification<PosCashRegisterJpa> spec = Specification.where(null);

        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status.trim())) {
            spec = spec.and(hasStatus(status));
        }
        if (siteId != null && !siteId.isBlank()) {
            spec = spec.and(hasSiteId(siteId));
        }
        if (search != null && !search.isBlank()) {
            spec = spec.and(searchByCodeOrName(search));
        }

        return spec;
    }
}
