package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.NotificationJpa;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface JpaNotificationRepository extends JpaRepository<NotificationJpa, String> {

    Page<NotificationJpa> findByUserIdOrderByCreatedAtDesc(String userId, Pageable pageable);

    Page<NotificationJpa> findByUserIdAndLuFalseOrderByCreatedAtDesc(String userId, Pageable pageable);

    long countByUserIdAndLuFalse(String userId);
}
