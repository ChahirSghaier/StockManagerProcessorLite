package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaCustomerRepository extends JpaRepository<CustomerJpa, Long> {

    List<CustomerJpa> findByActiveTrueOrderByFullNameAsc();

    Page<CustomerJpa> findByActiveTrueOrderByFullNameAsc(Pageable pageable);

    @Query("SELECT c FROM CustomerJpa c WHERE c.active = true AND (LOWER(c.fullName) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(c.code) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(c.phone) LIKE LOWER(CONCAT('%', :q, '%')))")
    Page<CustomerJpa> searchActive(@Param("q") String q, Pageable pageable);

    boolean existsByCode(String code);

    @Query("SELECT COUNT(c) FROM CustomerJpa c WHERE c.createdAt BETWEEN :start AND :end")
    long countNewCustomers(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT c.id, c.fullName FROM CustomerJpa c WHERE c.id IN :ids")
    List<Object[]> findNamesByIds(@Param("ids") List<Long> ids);
}
