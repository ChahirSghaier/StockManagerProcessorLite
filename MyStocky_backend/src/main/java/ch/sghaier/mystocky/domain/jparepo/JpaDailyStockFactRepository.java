package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.DailyStockFactJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.time.LocalDate;
import java.util.Optional;

@Repository
public interface JpaDailyStockFactRepository extends JpaRepository<DailyStockFactJpa, LocalDate> {

    void deleteByFactDate(LocalDate factDate);

    Optional<DailyStockFactJpa> findByFactDate(LocalDate factDate);

    Optional<DailyStockFactJpa> findTopByOrderByFactDateDesc();
}
