package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import ch.sghaier.mystocky.config.JpaConfig;
import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.stereotype.Component;

import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import org.junit.jupiter.api.Test;

class MoneyPersistenceIsolationArchitectureTest {
    @Test
    void probeEntityIsOutsideProductionJpaScanAndAdapterIsNotSpringWired() {
        EntityScan entityScan = JpaConfig.class.getAnnotation(EntityScan.class);
        assertNotNull(entityScan);
        String entityPackage = MoneyV2JpaRecord.class.getPackageName();
        assertTrue(Arrays.stream(entityScan.basePackages()).noneMatch(scanPackage ->
                entityPackage.equals(scanPackage) || entityPackage.startsWith(scanPackage + ".")));

        assertFalse(Arrays.stream(JpaMoneyPersistenceAdapter.class.getAnnotations())
                .map(annotation -> annotation.annotationType())
                .anyMatch(annotationType -> annotationType.equals(Component.class)
                        || Arrays.stream(annotationType.getAnnotations())
                        .anyMatch(meta -> meta.annotationType().equals(Component.class))));
    }
}
