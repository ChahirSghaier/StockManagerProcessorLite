package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.DailyFinancialFactJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface JpaDailyFinancialFactRepository extends JpaRepository<DailyFinancialFactJpa, LocalDate> {

    void deleteByFactDate(LocalDate factDate);

    List<DailyFinancialFactJpa> findByFactDateBetween(LocalDate start, LocalDate end);

    Optional<DailyFinancialFactJpa> findByFactDate(LocalDate factDate);

    Optional<DailyFinancialFactJpa> findTopByOrderByFactDateDesc();

    Optional<DailyFinancialFactJpa> findTopByOrderByFactDateAsc();
}
