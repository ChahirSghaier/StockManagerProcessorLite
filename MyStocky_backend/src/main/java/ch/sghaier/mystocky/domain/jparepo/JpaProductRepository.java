package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaProductRepository extends JpaRepository<ProductJpa, String>, JpaSpecificationExecutor<ProductJpa> {

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            UPDATE products
            SET pricing_schema_version = 2,
                prix_achat_minor = :purchaseMinor,
                prix_achat_currency = :purchaseCurrency,
                prix_achat_scale = :purchaseScale,
                prix_achat_basis = :purchaseBasis,
                prix_achat_scale_policy = :purchaseScalePolicy,
                prix_vente_minor = :saleMinor,
                prix_vente_currency = :saleCurrency,
                prix_vente_scale = :saleScale,
                prix_vente_basis = :saleBasis,
                prix_vente_scale_policy = :saleScalePolicy
            WHERE id = :productId
            """, nativeQuery = true)
    int replaceMoneyV2Pricing(
            @Param("productId") String productId,
            @Param("purchaseMinor") Long purchaseMinor,
            @Param("purchaseCurrency") String purchaseCurrency,
            @Param("purchaseScale") Integer purchaseScale,
            @Param("purchaseBasis") String purchaseBasis,
            @Param("purchaseScalePolicy") String purchaseScalePolicy,
            @Param("saleMinor") Long saleMinor,
            @Param("saleCurrency") String saleCurrency,
            @Param("saleScale") Integer saleScale,
            @Param("saleBasis") String saleBasis,
            @Param("saleScalePolicy") String saleScalePolicy
    );

    Optional<ProductJpa> findBySku(String sku);

    // A no-op UPDATE acquires SQLite's write lock while leaving product data unchanged.
    @Modifying(flushAutomatically = true)
    @Query(value = "UPDATE products SET id = id WHERE id = :productId", nativeQuery = true)
    int lockProductRowForUpdate(@Param("productId") String productId);

    List<ProductJpa> findByActifTrue();

    Page<ProductJpa> findByActifTrue(Pageable pageable);

    List<ProductJpa> findByCategorieId(String categorieId);

    Page<ProductJpa> findByCategorieId(String categorieId, Pageable pageable);

    Page<ProductJpa> findByCategorieIdAndActifTrue(String categorieId, Pageable pageable);

    List<ProductJpa> findByActifTrueAndCategorieId(String categorieId);

    @Query("SELECT p FROM ProductJpa p WHERE p.actif = true AND (LOWER(p.nom) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(p.sku) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(p.codeBarres) LIKE LOWER(CONCAT('%', :q, '%')))")
    Page<ProductJpa> searchActifsByNomOrSku(@Param("q") String searchTerm, Pageable pageable);

    @Query("SELECT p FROM ProductJpa p WHERE LOWER(p.nom) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(p.sku) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(p.codeBarres) LIKE LOWER(CONCAT('%', :q, '%'))")
    Page<ProductJpa> searchByNomOrSku(@Param("q") String searchTerm, Pageable pageable);

    @Query("SELECT p FROM ProductJpa p WHERE p.statut = 'RUPTURE'")
    List<ProductJpa> findByRupture();

    long countByActifTrue();

    long countByStatut(String statut);

    @Query("SELECT p FROM ProductJpa p ORDER BY p.dateModification DESC")
    Page<ProductJpa> findDashboardWindow(Pageable pageable);
}
