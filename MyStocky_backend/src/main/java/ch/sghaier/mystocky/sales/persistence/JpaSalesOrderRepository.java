package ch.sghaier.mystocky.sales.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

public interface JpaSalesOrderRepository extends JpaRepository<SalesOrderJpa, String> {
}
