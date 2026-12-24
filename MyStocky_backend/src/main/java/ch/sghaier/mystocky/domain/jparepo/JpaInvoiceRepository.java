package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public interface JpaInvoiceRepository extends JpaRepository<InvoiceJpa, String> {

    // ─── Already existed ────────────────────────────────────────────────

    List<InvoiceJpa> findByStatutAndDatePaiementBetween(String statut, LocalDateTime start, LocalDateTime end);

    List<InvoiceJpa> findByDateCreationBetweenAndStatut(LocalDateTime start, LocalDateTime end, String statut);

    List<InvoiceJpa> findByAgentIdAndDateEmissionBetween(String agentId, LocalDateTime start, LocalDateTime end);

    List<InvoiceJpa> findByCustomerLongIdAndDateEmissionBeforeOrderByDateEmissionDesc(Long customerLongId, LocalDateTime before);

    List<InvoiceJpa> findByCustomerLongIdOrderByDateEmissionDesc(Long customerLongId);

    @Query("SELECT i FROM InvoiceJpa i WHERE i.customerLongId IS NULL")
    List<InvoiceJpa> findUnlinkedInvoices();

    @Query("SELECT COALESCE(AVG(i.montantTtc), 0) FROM InvoiceJpa i")
    Double averageBasketAll();

    // ─── A. Filtres simples ─────────────────────────────────────────────

    Optional<InvoiceJpa> findByNumeroFacture(String numeroFacture);

    Optional<InvoiceJpa> findByNumeroFactureIgnoreCase(String numeroFacture);

    Page<InvoiceJpa> findByStatut(String statut, Pageable pageable);

    Page<InvoiceJpa> findByType(String type, Pageable pageable);

    Page<InvoiceJpa> findByNature(String nature, Pageable pageable);

    // ─── B. Filtres composés ───────────────────────────────────────────

    Page<InvoiceJpa> findByTypeAndStatut(String type, String statut, Pageable pageable);

    Page<InvoiceJpa> findByTypeAndNature(String type, String nature, Pageable pageable);

    Page<InvoiceJpa> findByStatutAndNature(String statut, String nature, Pageable pageable);

    Page<InvoiceJpa> findByTypeAndStatutAndNature(String type, String statut, String nature, Pageable pageable);

    // ─── C. Agrégations et listing standardisés ────────────────────────

    long countByStatutNot(String statut);

    Page<InvoiceJpa> findAllByOrderByDateCreationDesc(Pageable pageable);

    Page<InvoiceJpa> findByDateCreationGreaterThanEqualOrderByDateCreationDesc(LocalDateTime from, Pageable pageable);

    @Query("SELECT i FROM InvoiceJpa i WHERE i.type = :type AND i.dateCreation BETWEEN :start AND :end ORDER BY i.dateCreation DESC")
    List<InvoiceJpa> findByTypeAndDateCreationBetween(@Param("type") String type, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end, Pageable pageable);

    @Query("SELECT i FROM InvoiceJpa i WHERE i.type = :type AND i.statut = :statut AND i.datePaiement BETWEEN :start AND :end ORDER BY i.dateCreation DESC")
    List<InvoiceJpa> findByTypeAndStatutAndDatePaiementBetween(@Param("type") String type, @Param("statut") String statut, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end, Pageable pageable);

    // ─── D. Agent-scoped filters ─────────────────────────────────────────

    Page<InvoiceJpa> findByAgentId(String agentId, Pageable pageable);

    Page<InvoiceJpa> findByAgentIdAndStatut(String agentId, String statut, Pageable pageable);

    Page<InvoiceJpa> findByAgentIdAndType(String agentId, String type, Pageable pageable);

    Page<InvoiceJpa> findByAgentIdAndNature(String agentId, String nature, Pageable pageable);

    Page<InvoiceJpa> findByAgentIdAndTypeAndStatut(String agentId, String type, String statut, Pageable pageable);

    Page<InvoiceJpa> findByAgentIdAndTypeAndNature(String agentId, String type, String nature, Pageable pageable);

    Page<InvoiceJpa> findByAgentIdAndStatutAndNature(String agentId, String statut, String nature, Pageable pageable);

    Page<InvoiceJpa> findByAgentIdAndTypeAndStatutAndNature(String agentId, String type, String statut, String nature, Pageable pageable);

    Page<InvoiceJpa> findByAgentIdAndDateCreationBetween(String agentId, LocalDateTime start, LocalDateTime end, Pageable pageable);

    // ─── D2. Session-scoped filters (S22-C canonical read path) ──────────

    Page<InvoiceJpa> findBySessionId(String sessionId, Pageable pageable);

    // ─── E. Product-based lookups ────────────────────────────────────────

    @Query("SELECT DISTINCT i FROM InvoiceJpa i JOIN InvoiceLineJpa l ON l.invoice.id = i.id WHERE l.productId = :productId AND i.type = :type AND i.statut <> 'ANNULEE' ORDER BY i.dateCreation DESC")
    List<InvoiceJpa> findByProductInLines(@Param("productId") String productId, @Param("type") String type, Pageable pageable);

    @Query("SELECT DISTINCT i FROM InvoiceJpa i JOIN InvoiceLineJpa l ON l.invoice.id = i.id WHERE l.productId IN :productIds AND i.type = :type AND i.statut <> 'ANNULEE'")
    List<InvoiceJpa> findByProductIdsInLines(@Param("productIds") Set<String> productIds, @Param("type") String type);

    @Query("SELECT DISTINCT i FROM InvoiceJpa i JOIN InvoiceLineJpa l ON l.invoice.id = i.id WHERE i.type = :type AND i.statut <> 'ANNULEE' AND (l.productId = :productId OR (:productName <> '' AND l.nomProduit LIKE %:productName%)) ORDER BY i.dateCreation DESC")
    List<InvoiceJpa> findByProductInLinesOrName(@Param("productId") String productId, @Param("productName") String productName, @Param("type") String type, Pageable pageable);

    @Query("SELECT DISTINCT l.invoice.id FROM InvoiceLineJpa l")
    Set<String> findAllInvoiceIdsWithLines();

    @Query("SELECT DISTINCT r.invoice.id FROM InvoiceReturnJpa r")
    Set<String> findAllInvoiceIdsWithReturns();

    // ─── F. Search by numeroFacture (LIKE) ───────────────────────────────

    @Query("SELECT i FROM InvoiceJpa i WHERE "
         + "(:statut IS NULL OR i.statut = :statut) AND "
         + "(:type IS NULL OR i.type = :type) AND "
         + "(:nature IS NULL OR i.nature = :nature) AND "
         + "(:search IS NULL OR LOWER(i.numeroFacture) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<InvoiceJpa> findByFiltersWithSearch(
            @Param("statut") String statut,
            @Param("type") String type,
            @Param("nature") String nature,
            @Param("search") String search,
            Pageable pageable
    );

    @Query("SELECT i FROM InvoiceJpa i WHERE "
         + "i.agentId = :agentId AND "
         + "(:statut IS NULL OR i.statut = :statut) AND "
         + "(:type IS NULL OR i.type = :type) AND "
         + "(:nature IS NULL OR i.nature = :nature) AND "
         + "(:search IS NULL OR LOWER(i.numeroFacture) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<InvoiceJpa> findByAgentIdWithFiltersAndSearch(
            @Param("agentId") String agentId,
            @Param("statut") String statut,
            @Param("type") String type,
            @Param("nature") String nature,
            @Param("search") String search,
            Pageable pageable
    );
}
