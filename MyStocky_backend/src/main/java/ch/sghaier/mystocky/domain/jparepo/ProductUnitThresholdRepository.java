package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ProductUnitThresholdJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface ProductUnitThresholdRepository extends JpaRepository<ProductUnitThresholdJpa, ProductUnitThresholdJpa.ThresholdId> {

    List<ProductUnitThresholdJpa> findByProduct_Id(String productId);

    Optional<ProductUnitThresholdJpa> findByProduct_IdAndUnit(String productId, String unit);

    void deleteByProduct_Id(String productId);
}
