package ch.sghaier.mystocky.inventory.config;

import ch.sghaier.mystocky.inventory.domain.session.InventorySessionFactory;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySequenceGenerator;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySnapshotProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class InventoryConfig {

    @Bean
    public InventorySessionFactory inventorySessionFactory(
            InventorySnapshotProvider snapshotProvider,
            InventorySequenceGenerator sequenceGenerator) {
        return new InventorySessionFactory(snapshotProvider, sequenceGenerator);
    }
}
