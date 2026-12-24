package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ProductUnitPriceJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface JpaProductUnitPriceRepository extends JpaRepository<ProductUnitPriceJpa, String> {
    List<ProductUnitPriceJpa> findAllByProductIdOrderByUnitCodeAscPriceKindAsc(String productId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from ProductUnitPriceJpa p where p.productId = :productId")
    int deleteAllByProductId(@Param("productId") String productId);
}
