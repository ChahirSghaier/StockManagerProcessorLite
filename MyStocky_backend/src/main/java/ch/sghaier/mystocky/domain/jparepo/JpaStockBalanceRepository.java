package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaStockBalanceRepository extends JpaRepository<StockBalanceJpa, Long>, JpaSpecificationExecutor<StockBalanceJpa> {

    @EntityGraph(attributePaths = {"product", "location"})
    List<StockBalanceJpa> findByProduct_Id(String productId);

    boolean existsByProduct_Id(String productId);

    @EntityGraph(attributePaths = {"product", "location"})
    List<StockBalanceJpa> findByProduct_IdIn(List<String> productIds);

    void deleteByProduct_Id(String productId);

    @Query("SELECT b FROM StockBalanceJpa b WHERE b.product.id = :productId AND b.location.code = :locationCode")
    Optional<StockBalanceJpa> findByProductIdAndLocationCode(@Param("productId") String productId, @Param("locationCode") String locationCode);

    @Query("SELECT b FROM StockBalanceJpa b WHERE b.product.id = :productId AND b.location.code = :locationCode AND b.baseUnit = :baseUnit")
    Optional<StockBalanceJpa> findByProductIdAndLocationCodeAndUnit(@Param("productId") String productId, @Param("locationCode") String locationCode, @Param("baseUnit") String baseUnit);

    @Query("SELECT b FROM StockBalanceJpa b WHERE b.product.id = :productId AND b.location.code = :locationCode")
    List<StockBalanceJpa> findAllByProductIdAndLocationCode(@Param("productId") String productId, @Param("locationCode") String locationCode);

    @Query("SELECT b FROM StockBalanceJpa b JOIN FETCH b.product JOIN FETCH b.location WHERE b.location.code = :locationCode")
    List<StockBalanceJpa> findByLocationCode(@Param("locationCode") String locationCode);

    @Query("SELECT COALESCE(SUM(b.currentQuantity), 0) FROM StockBalanceJpa b")
    Double aggregateStockByProduct();

    @Query("SELECT COALESCE(SUM(b.currentQuantity), 0) FROM StockBalanceJpa b WHERE b.product.id = :productId")
    Double aggregateStockByProductId(@Param("productId") String productId);

    @Query("SELECT b.product.id, b.location.code, b.baseUnit, COALESCE(SUM(b.currentQuantity), 0) FROM StockBalanceJpa b GROUP BY b.product.id, b.location.code, b.baseUnit")
    List<Object[]> aggregateStockByLocationKey();

    @Query("SELECT b.location.code, b.product.id, COALESCE(SUM(b.currentQuantity), 0) FROM StockBalanceJpa b WHERE b.currentQuantity > 0 GROUP BY b.location.code, b.product.id")
    List<Object[]> aggregateStockByLocationAndProduct();
}
