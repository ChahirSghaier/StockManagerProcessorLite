package ch.sghaier.mystocky.domain.spec;

import ch.sghaier.mystocky.domain.entity.UserJpa;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

public class AdminUserSpecifications {

    private static final String ACCOUNT_ACTIVE = "ACTIVE";
    private static final String ACCOUNT_SUSPENDED = "SUSPENDED";
    private static final String ACCOUNT_DISABLED = "DISABLED";

    public static Specification<UserJpa> hasRole(String role) {
        return (root, query, cb) ->
                role == null ? null : cb.equal(root.get("role"), role);
    }

    public static Specification<UserJpa> hasAccountStatus(String status) {
        return (root, query, cb) -> {
            if (status == null) return null;

            if (ACCOUNT_ACTIVE.equals(status)) {
                return cb.or(
                        cb.equal(root.get("accountStatus"), ACCOUNT_ACTIVE),
                        cb.and(
                                cb.isNull(root.get("accountStatus")),
                                cb.equal(root.get("actif"), true)
                        )
                );
            }

            if (ACCOUNT_SUSPENDED.equals(status)) {
                return cb.equal(root.get("accountStatus"), ACCOUNT_SUSPENDED);
            }

            return cb.or(
                    cb.equal(root.get("accountStatus"), ACCOUNT_DISABLED),
                    cb.and(
                            cb.isNull(root.get("accountStatus")),
                            cb.or(
                                    cb.equal(root.get("actif"), false),
                                    cb.isNull(root.get("actif"))
                            )
                    )
            );
        };
    }

    public static Specification<UserJpa> search(String search) {
        return (root, query, cb) -> {
            if (search == null) return null;

            String like = "%" + search.toLowerCase() + "%";

            return cb.or(
                    cb.like(cb.lower(root.get("username")), like),
                    cb.like(cb.lower(root.get("email")), like),
                    cb.like(cb.lower(root.get("nom")), like)
            );
        };
    }
}
