package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ProductImageJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaProductImageRepository extends JpaRepository<ProductImageJpa, Long> {

    List<ProductImageJpa> findByProduct_IdOrderBySortOrderAscIdAsc(String productId);

    Optional<ProductImageJpa> findByIdAndProduct_Id(Long id, String productId);

    void deleteByProduct_Id(String productId);
}
