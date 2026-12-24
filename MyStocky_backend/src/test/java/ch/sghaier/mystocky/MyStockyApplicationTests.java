package ch.sghaier.mystocky;

import ch.sghaier.mystocky.procurement.internal.JpaPurchaseOrderRepositoryAdapter;
import ch.sghaier.mystocky.procurement.internal.JpaSupplierRepositoryAdapter;
import ch.sghaier.mystocky.procurement.internal.InMemoryPurchaseOrderRepository;
import ch.sghaier.mystocky.procurement.internal.InMemorySupplierRepository;
import ch.sghaier.mystocky.procurement.internal.PurchaseOrderRepository;
import ch.sghaier.mystocky.procurement.internal.SupplierRepository;
import ch.sghaier.mystocky.returns.api.ReturnRepositoryPort;
import ch.sghaier.mystocky.returns.internal.jpa.JpaReturnRepositoryAdapter;
import ch.sghaier.mystocky.returns.internal.InMemoryReturnOrderRepository;
import ch.sghaier.mystocky.inventory.domain.reservation.port.ReservationRepository;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySessionRepository;
import ch.sghaier.mystocky.inventory.internal.jpa.JpaInventorySessionRepositoryAdapter;
import ch.sghaier.mystocky.inventory.internal.jpa.JpaReservationRepositoryAdapter;
import ch.sghaier.mystocky.inventory.internal.reservation.InMemoryReservationRepository;
import ch.sghaier.mystocky.sales.internal.SalesOrderRepository;
import ch.sghaier.mystocky.sales.internal.InMemorySalesOrderRepository;
import ch.sghaier.mystocky.sales.internal.jpa.JpaSalesOrderRepositoryAdapter;
import ch.sghaier.mystocky.transfer.internal.TransferOrderRepository;
import ch.sghaier.mystocky.transfer.internal.InMemoryTransferOrderRepository;
import ch.sghaier.mystocky.transfer.internal.jpa.JpaTransferOrderRepositoryAdapter;
import java.util.Map;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.AopProxyUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles({"prod", "jpa"})

class MyStockyApplicationTests {

    @Autowired
    private ApplicationContext applicationContext;

    @Autowired
    private Environment environment;

    @Test
    void contextLoads() {
    }

    @Test
    void jpaProfileSelectsExactlyOneDurableAdapterPerOrderRepositoryPort() {
        assertSingleAdapter(ReturnRepositoryPort.class, JpaReturnRepositoryAdapter.class);
        assertSingleAdapter(SalesOrderRepository.class, JpaSalesOrderRepositoryAdapter.class);
        assertSingleAdapter(TransferOrderRepository.class, JpaTransferOrderRepositoryAdapter.class);
        assertSingleAdapter(PurchaseOrderRepository.class, JpaPurchaseOrderRepositoryAdapter.class);
        assertSingleAdapter(SupplierRepository.class, JpaSupplierRepositoryAdapter.class);
        assertSingleAdapter(ReservationRepository.class, JpaReservationRepositoryAdapter.class);
        assertSingleAdapter(InventorySessionRepository.class, JpaInventorySessionRepositoryAdapter.class);
        Assertions.assertTrue(applicationContext.getBeansOfType(InMemoryReturnOrderRepository.class).isEmpty());
        Assertions.assertTrue(applicationContext.getBeansOfType(InMemorySalesOrderRepository.class).isEmpty());
        Assertions.assertTrue(applicationContext.getBeansOfType(InMemoryTransferOrderRepository.class).isEmpty());
        Assertions.assertTrue(applicationContext.getBeansOfType(InMemoryPurchaseOrderRepository.class).isEmpty());
        Assertions.assertTrue(applicationContext.getBeansOfType(InMemorySupplierRepository.class).isEmpty());
        Assertions.assertTrue(applicationContext.getBeansOfType(InMemoryReservationRepository.class).isEmpty());
        Assertions.assertTrue(environment.acceptsProfiles(org.springframework.core.env.Profiles.of("prod")));
        Assertions.assertTrue(environment.acceptsProfiles(org.springframework.core.env.Profiles.of("jpa")));
    }

    private <T> void assertSingleAdapter(Class<T> port, Class<?> expectedAdapter) {
        Map<String, T> adapters = applicationContext.getBeansOfType(port);
        Assertions.assertEquals(1, adapters.size(), "Expected exactly one adapter for " + port.getSimpleName());
        Assertions.assertEquals(expectedAdapter, AopProxyUtils.ultimateTargetClass(adapters.values().iterator().next()));
    }

}
