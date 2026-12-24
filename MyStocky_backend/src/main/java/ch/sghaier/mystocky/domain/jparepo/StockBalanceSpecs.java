package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.dto.produit.LocationProductsFilter;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

import jakarta.persistence.criteria.Predicate;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

public class StockBalanceSpecs {

    public static Specification<StockBalanceJpa> byFilter(String locationCode, LocationProductsFilter filter) {
        return (root, query, criteriaBuilder) -> {
            List<Predicate> predicates = new ArrayList<>();

            // Filter by locationCode
            if (StringUtils.hasText(locationCode)) {
                predicates.add(criteriaBuilder.equal(root.get("location").get("code"), locationCode));
            }

            if (filter != null) {
                // Filter by SKU
                if (StringUtils.hasText(filter.getSku())) {
                    String pattern = "%" + filter.getSku().toLowerCase() + "%";
                    predicates.add(criteriaBuilder.or(
                            criteriaBuilder.like(criteriaBuilder.lower(root.get("product").get("sku")), pattern),
                            criteriaBuilder.like(criteriaBuilder.lower(root.get("product").get("codeBarres")), pattern),
                            criteriaBuilder.like(criteriaBuilder.lower(root.get("product").get("nom")), pattern)
                    ));
                }

                // Filter by category
                if (StringUtils.hasText(filter.getCategorie())) {
                    predicates.add(criteriaBuilder.equal(root.get("product").get("categorieId"), filter.getCategorie()));
                }

                // Filter by minQuantity
                if (filter.getMinQuantity() != null && filter.getMinQuantity().compareTo(BigDecimal.ZERO) > 0) {
                    predicates.add(criteriaBuilder.greaterThanOrEqualTo(root.get("currentQuantity"), filter.getMinQuantity()));
                }
            }

            return criteriaBuilder.and(predicates.toArray(new Predicate[0]));
        };
    }
}
