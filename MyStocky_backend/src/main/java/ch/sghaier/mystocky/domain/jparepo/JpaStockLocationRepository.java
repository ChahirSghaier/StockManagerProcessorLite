package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaStockLocationRepository extends JpaRepository<StockLocationJpa, String> {

    Optional<StockLocationJpa> findByCode(String code);

    List<StockLocationJpa> findByActiveTrue();

    List<StockLocationJpa> findByActiveTrueAndType(LocationType type);

    boolean existsByCode(String code);

    // Règle de résolution E5 : le candidat retenu est toujours celui de plus petit
    // (display_order, id). Un display_order NULL est traité comme le plus grand.
    // Ces requêtes ordonnées sont les seules sources d'une résolution automatique.
    @Query("select l from StockLocationJpa l where l.active = true and l.type = :type order by coalesce(l.displayOrder, 2147483647) asc, l.id asc")
    List<StockLocationJpa> findActiveByTypeOrdered(LocationType type);

    @Query("select l from StockLocationJpa l where l.active = true and l.kind = :kind order by coalesce(l.displayOrder, 2147483647) asc, l.id asc")
    List<StockLocationJpa> findActiveByKindOrdered(LocationKind kind);

    @Query("select l from StockLocationJpa l where l.active = true order by coalesce(l.displayOrder, 2147483647) asc, l.id asc")
    List<StockLocationJpa> findAllActiveOrdered();

    @Query("select l from StockLocationJpa l where l.type = :type and l.parent is null order by coalesce(l.displayOrder, 2147483647) asc, l.id asc")
    List<StockLocationJpa> findByTypeAndParentIsNullOrdered(LocationType type);

    List<StockLocationJpa> findByTypeAndParentIsNull(LocationType type);

    List<StockLocationJpa> findByParentIsNull();

    List<StockLocationJpa> findByParent_Code(String parentCode);

    long countByParent_Id(String parentId);
}
