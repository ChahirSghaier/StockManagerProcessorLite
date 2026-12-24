package ch.sghaier.mystocky.domain.jparepo;

import ch.sghaier.mystocky.domain.entity.CustomerDailySalesFactJpa;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.time.LocalDate;
import java.util.List;

@Repository
public interface JpaCustomerDailySalesFactRepository extends JpaRepository<CustomerDailySalesFactJpa, Long> {

    void deleteByFactDate(LocalDate factDate);

    List<CustomerDailySalesFactJpa> findByFactDateBetween(LocalDate start, LocalDate end);

    @Query("SELECT c.customer.id, SUM(c.revenueTtc), SUM(c.revenueHt), SUM(c.grossProfitHt), SUM(c.invoiceCount), SUM(c.paidInvoiceCount), SUM(c.qtySold), AVG(c.revenueTtc) FROM CustomerDailySalesFactJpa c WHERE c.factDate >= :since GROUP BY c.customer.id")
    List<Object[]> aggregateCustomerRevenue(@Param("since") LocalDate since);

    @Query("SELECT c.customer.id FROM CustomerDailySalesFactJpa c WHERE c.factDate >= :from GROUP BY c.customer.id HAVING MAX(c.factDate) < :inactiveBefore")
    List<Object[]> findInactiveCustomers(@Param("from") LocalDate from, @Param("inactiveBefore") LocalDate inactiveBefore);

    @Query("SELECT c.customer.id, MAX(c.factDate) FROM CustomerDailySalesFactJpa c WHERE c.factDate >= :since GROUP BY c.customer.id")
    List<Object[]> findLastPurchaseByCustomer(@Param("since") LocalDate since);
}
