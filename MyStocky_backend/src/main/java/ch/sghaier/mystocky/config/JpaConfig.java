package ch.sghaier.mystocky.config;

import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

@Configuration
@EnableJpaRepositories(basePackages = {
    "ch.sghaier.mystocky.domain.jparepo",
    "ch.sghaier.mystocky.returns.persistence",
    "ch.sghaier.mystocky.sales.persistence",
    "ch.sghaier.mystocky.transfer.persistence",
    "ch.sghaier.mystocky.services.stock.persistence",
    "ch.sghaier.mystocky.stock.internal.jpa"
})
@EntityScan(basePackages = {
    "ch.sghaier.mystocky.domain.entity",
    "ch.sghaier.mystocky.procurement.persistence",
    "ch.sghaier.mystocky.returns.persistence",
    "ch.sghaier.mystocky.sales.persistence",
    "ch.sghaier.mystocky.transfer.persistence",
    "ch.sghaier.mystocky.services.stock.persistence",
    "ch.sghaier.mystocky.stock.internal.jpa"
})
public class JpaConfig {
}
