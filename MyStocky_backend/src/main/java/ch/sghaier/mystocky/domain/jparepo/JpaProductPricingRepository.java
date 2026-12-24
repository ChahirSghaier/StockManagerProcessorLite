package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ProductPricingJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaProductPricingRepository extends JpaRepository<ProductPricingJpa, String> {
}
