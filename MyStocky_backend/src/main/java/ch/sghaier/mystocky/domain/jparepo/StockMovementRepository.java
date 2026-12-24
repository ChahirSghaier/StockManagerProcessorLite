package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface StockMovementRepository extends JpaRepository<StockMovementJpa, String> {

    @Query("SELECT sm FROM StockMovementJpa sm " +
           "WHERE (:productId IS NULL OR sm.product.id = :productId) " +
           "AND (:locationCode IS NULL OR (sm.fromLocation IS NOT NULL AND sm.fromLocation.code = :locationCode) OR (sm.toLocation IS NOT NULL AND sm.toLocation.code = :locationCode)) " +
           "AND (:startDate IS NULL OR sm.timestamp >= :startDate) " +
           "AND (:endDate IS NULL OR sm.timestamp <= :endDate) " +
           "AND (:reasons IS NULL OR sm.type IN :reasons) " +
           "ORDER BY sm.timestamp DESC")
    Page<StockMovementJpa> findMovements(
            @Param("productId") String productId,
            @Param("locationCode") String locationCode,
            @Param("startDate") java.time.LocalDateTime startDate,
            @Param("endDate") java.time.LocalDateTime endDate,
            @Param("reasons") List<String> reasons,
            Pageable pageable);

    @Query("SELECT sm FROM StockMovementJpa sm " +
           "WHERE sm.product.id = :productId " +
           "AND ((sm.fromLocation IS NOT NULL AND sm.fromLocation.code = :locationCode) OR (sm.toLocation IS NOT NULL AND sm.toLocation.code = :locationCode)) " +
           "ORDER BY sm.timestamp DESC")
    List<StockMovementJpa> findByProductIdAndLocationCodeOrderByCreatedAtDesc(
            @Param("productId") String productId,
            @Param("locationCode") String locationCode);
}
