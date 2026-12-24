package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.UserJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface JpaUserRepository extends JpaRepository<UserJpa, String>, JpaSpecificationExecutor<UserJpa> {

    Optional<UserJpa> findByUsername(String username);

    Optional<UserJpa> findByEmail(String email);

    long countByRole(String role);

    long countByRoleAndActifTrue(String role);

    @Query("SELECT u FROM UserJpa u WHERE u.role = :role AND (u.actif = true OR u.actif IS NULL)")
    List<UserJpa> findActiveByRole(@Param("role") String role);
}
