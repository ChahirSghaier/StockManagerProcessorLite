package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ProductDailySalesFactJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDate;
import java.util.List;

@Repository
public interface JpaProductDailySalesFactRepository extends JpaRepository<ProductDailySalesFactJpa, Long> {

    void deleteByFactDate(LocalDate factDate);

    List<ProductDailySalesFactJpa> findByFactDate(LocalDate factDate);

    List<ProductDailySalesFactJpa> findByFactDateBetween(LocalDate start, LocalDate end);

    @Query("SELECT p.product.id AS productId, SUM(p.qtySold) AS totalQty, SUM(p.revenueTtc) AS totalRevenue FROM ProductDailySalesFactJpa p WHERE p.factDate >= :start GROUP BY p.product.id ORDER BY totalQty DESC")
    List<Object[]> aggregateTopSelling(@Param("start") LocalDate start);

    @Query("SELECT p.product.id AS productId, SUM(p.qtySold) AS totalQty, SUM(p.revenueTtc) AS totalRevenue FROM ProductDailySalesFactJpa p WHERE p.factDate BETWEEN :start AND :end GROUP BY p.product.id ORDER BY totalQty DESC")
    List<Object[]> aggregateTopSelling(@Param("start") LocalDate start, @Param("end") LocalDate end);

    @Query("SELECT p.product.id AS productId, SUM(p.qtySold) AS totalQty, COUNT(DISTINCT p.factDate) AS activeDays FROM ProductDailySalesFactJpa p WHERE p.factDate >= :start GROUP BY p.product.id")
    List<Object[]> aggregateRotationData(@Param("start") LocalDate start);

    @Query("SELECT p.product.id AS productId, SUM(p.qtySold) AS totalQty, COUNT(DISTINCT p.factDate) AS activeDays FROM ProductDailySalesFactJpa p WHERE p.factDate BETWEEN :start AND :end GROUP BY p.product.id")
    List<Object[]> aggregateRotationData(@Param("start") LocalDate start, @Param("end") LocalDate end);

    @Query("SELECT p.product.id AS productId, SUM(p.revenueHt) AS totalRevenue, SUM(p.costHt) AS totalCost, SUM(p.grossProfitHt) AS totalProfit FROM ProductDailySalesFactJpa p WHERE p.factDate >= :start GROUP BY p.product.id")
    List<Object[]> aggregateProfitability(@Param("start") LocalDate start);

    @Query("SELECT p.product.id AS productId, SUM(p.revenueHt) AS totalRevenue, SUM(p.costHt) AS totalCost, SUM(p.grossProfitHt) AS totalProfit FROM ProductDailySalesFactJpa p WHERE p.factDate BETWEEN :start AND :end GROUP BY p.product.id")
    List<Object[]> aggregateProfitability(@Param("start") LocalDate start, @Param("end") LocalDate end);

    @Query("SELECT p.product.id FROM ProductDailySalesFactJpa p WHERE p.factDate >= :start GROUP BY p.product.id HAVING SUM(p.qtySold) = 0")
    List<String> findDeadStockProductIds(@Param("start") LocalDate start);

    @Query("SELECT p.product.id FROM ProductDailySalesFactJpa p WHERE p.factDate BETWEEN :start AND :end GROUP BY p.product.id HAVING SUM(p.qtySold) = 0")
    List<String> findDeadStockProductIds(@Param("start") LocalDate start, @Param("end") LocalDate end);

    @Query("SELECT p.productCategoryId AS categoryId, SUM(p.revenueTtc) AS totalRevenue, SUM(p.qtySold) AS totalQty FROM ProductDailySalesFactJpa p WHERE p.factDate >= :start GROUP BY p.productCategoryId")
    List<Object[]> aggregateByCategory(@Param("start") LocalDate start);

    @Query("SELECT p.productCategoryId AS categoryId, SUM(p.revenueTtc) AS totalRevenue, SUM(p.qtySold) AS totalQty FROM ProductDailySalesFactJpa p WHERE p.factDate BETWEEN :start AND :end GROUP BY p.productCategoryId")
    List<Object[]> aggregateByCategory(@Param("start") LocalDate start, @Param("end") LocalDate end);

    @Query("SELECT p.factDate AS day, SUM(p.revenueTtc) AS total FROM ProductDailySalesFactJpa p WHERE p.factDate >= :start GROUP BY p.factDate ORDER BY p.factDate ASC")
    List<Object[]> aggregateDailyRevenue(@Param("start") LocalDate start);
}
