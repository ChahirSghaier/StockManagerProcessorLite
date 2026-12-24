package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.Optional;

@Repository
public interface JpaCategoryRepository extends JpaRepository<CategoryJpa, String> {

    Optional<CategoryJpa> findByNameIgnoreCase(String name);

    @Query("SELECT c FROM CategoryJpa c WHERE LOWER(c.name) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(c.description) LIKE LOWER(CONCAT('%', :q, '%'))")
    java.util.List<CategoryJpa> search(@Param("q") String query);
}
