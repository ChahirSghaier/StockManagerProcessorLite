package ch.sghaier.mystocky;

import ch.sghaier.mystocky.returns.api.ReturnRepositoryPort;
import ch.sghaier.mystocky.returns.api.ReturnStockPort;
import ch.sghaier.mystocky.returns.internal.InMemoryReturnOrderRepository;
import ch.sghaier.mystocky.returns.internal.ReturnService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.NoSuchBeanDefinitionException;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class ProductionPersistenceFailFastTest {

    @Test
    void productionWithoutDurableReturnAdapterFailsInsteadOfSelectingMemory() {
        new ApplicationContextRunner()
                .withPropertyValues("spring.profiles.active=prod")
                .withUserConfiguration(ProductionWithoutReturnAdapter.class)
                .run(context -> {
                    Throwable failure = context.getStartupFailure();
                    assertNotNull(failure);
                    assertTrue(hasCause(failure, NoSuchBeanDefinitionException.class));
                    assertTrue(hasMessage(failure, ReturnRepositoryPort.class.getSimpleName()));
                });
    }

    @Test
    void productionProfileDoesNotRegisterMemoryReturnAdapter() {
        new ApplicationContextRunner()
                .withPropertyValues("spring.profiles.active=prod")
                .withUserConfiguration(MemoryReturnAdapterOnly.class)
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    assertTrue(context.getBeansOfType(ReturnRepositoryPort.class).isEmpty());
                });
    }

    @Test
    void memoryAdapterIsAvailableOnlyInTestProfile() {
        new ApplicationContextRunner()
                .withPropertyValues("spring.profiles.active=test")
                .withUserConfiguration(MemoryReturnAdapterOnly.class)
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    assertNotNull(context.getBean(ReturnRepositoryPort.class));
                });

        new ApplicationContextRunner()
                .withPropertyValues("spring.profiles.active=dev")
                .withUserConfiguration(MemoryReturnAdapterOnly.class)
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    assertTrue(context.getBeansOfType(ReturnRepositoryPort.class).isEmpty());
                });
    }

    private static boolean hasCause(Throwable failure, Class<? extends Throwable> expected) {
        for (Throwable current = failure; current != null; current = current.getCause()) {
            if (expected.isInstance(current)) return true;
        }
        return false;
    }

    private static boolean hasMessage(Throwable failure, String expected) {
        for (Throwable current = failure; current != null; current = current.getCause()) {
            if (current.getMessage() != null && current.getMessage().contains(expected)) return true;
        }
        return false;
    }

    @Configuration(proxyBeanMethods = false)
    @Import({ReturnService.class, InMemoryReturnOrderRepository.class})
    static class ProductionWithoutReturnAdapter {
        @Bean
        ReturnStockPort returnStockPort() {
            return mock(ReturnStockPort.class);
        }
    }

    @Configuration(proxyBeanMethods = false)
    @Import(InMemoryReturnOrderRepository.class)
    static class MemoryReturnAdapterOnly {
    }
}
