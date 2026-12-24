package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaStockMovementRepository extends JpaRepository<StockMovementJpa, String>,
        JpaSpecificationExecutor<StockMovementJpa> {

    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    Page<StockMovementJpa> findByProduct_Id(String productId, Pageable pageable);

    boolean existsByProduct_Id(String productId);

    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    List<StockMovementJpa> findByProduct_Id(String productId);

    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    List<StockMovementJpa> findByProduct_IdAndTimestampBetweenOrderByTimestampDesc(String productId, LocalDateTime start, LocalDateTime end);

    Optional<StockMovementJpa> findByIdempotencyKey(String idempotencyKey);

    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    @Query("SELECT m FROM StockMovementJpa m WHERE m.fromLocation.code = :code")
    List<StockMovementJpa> findByFromLocationCode(@Param("code") String code);

    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    @Query("SELECT m FROM StockMovementJpa m WHERE m.toLocation.code = :code")
    List<StockMovementJpa> findByToLocationCode(@Param("code") String code);

    /**
     * C2 — Paginated DB query for location movements (replaces in-memory double fetch).
     * Filters by fromLocation OR toLocation code, with optional date bounds.
     */
    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    @Query("SELECT m FROM StockMovementJpa m WHERE (m.fromLocation.code = :code OR m.toLocation.code = :code) " +
           "AND (:from IS NULL OR m.timestamp >= :from) " +
           "AND (:to IS NULL OR m.timestamp <= :to) " +
           "ORDER BY m.timestamp DESC")
    Page<StockMovementJpa> findByLocationCodePaginated(
            @Param("code") String code,
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to,
            Pageable pageable);

    @Query("SELECT COUNT(m) FROM StockMovementJpa m WHERE m.fromLocation.code = :code OR m.toLocation.code = :code")
    long countByFromLocationCodeOrToLocationCode(@Param("code") String code);

    @Query("SELECT m.fromLocation.code, COUNT(m) FROM StockMovementJpa m WHERE m.fromLocation IS NOT NULL GROUP BY m.fromLocation.code")
    List<Object[]> countGroupedByFromLocationCode();

    @Query("SELECT m.toLocation.code, COUNT(m) FROM StockMovementJpa m WHERE m.toLocation IS NOT NULL GROUP BY m.toLocation.code")
    List<Object[]> countGroupedByToLocationCode();

    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    @Query("SELECT m FROM StockMovementJpa m ORDER BY m.timestamp DESC")
    Page<StockMovementJpa> findAllByOrderByTimestampDesc(Pageable pageable);

    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    @Query("SELECT m FROM StockMovementJpa m WHERE m.timestamp BETWEEN :start AND :end ORDER BY m.timestamp DESC")
    List<StockMovementJpa> findByTimestampBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @EntityGraph(attributePaths = {"product", "fromLocation", "toLocation"})
    @Query("SELECT m FROM StockMovementJpa m WHERE m.product.id = :productId AND m.timestamp BETWEEN :start AND :end ORDER BY m.timestamp DESC")
    List<StockMovementJpa> findByProductAndTimestampBetween(@Param("productId") String productId, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT COUNT(m) FROM StockMovementJpa m WHERE m.type = :type AND m.timestamp BETWEEN :start AND :end")
    long countByTypeAndTimestampBetween(@Param("type") String type, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT COALESCE(SUM(m.quantite), 0) FROM StockMovementJpa m WHERE m.type = :type AND m.timestamp BETWEEN :start AND :end")
    Double sumQuantiteByTypeAndTimestampBetween(@Param("type") String type, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    List<StockMovementJpa> findByOriginType(String originType);

    List<StockMovementJpa> findByOriginTypeAndOriginId(String originType, String originId);
}
