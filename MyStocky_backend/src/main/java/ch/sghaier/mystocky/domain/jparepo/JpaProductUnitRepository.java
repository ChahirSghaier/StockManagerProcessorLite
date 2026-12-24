package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface JpaProductUnitRepository extends JpaRepository<ProductUnitJpa, Long> {

    List<ProductUnitJpa> findByProduct_Id(String productId);
}
