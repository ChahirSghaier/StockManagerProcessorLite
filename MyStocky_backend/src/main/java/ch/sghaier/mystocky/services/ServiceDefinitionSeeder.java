package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.ServiceDefinitionJpa;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@ConditionalOnProperty(name = "mystocky.seed.demo-data", havingValue = "true")
@RequiredArgsConstructor
@Slf4j
public class ServiceDefinitionSeeder {

    private final ServiceDefinitionService service;

    @PostConstruct
    public void seedDefaults() {
        List<ServiceDefinitionJpa> existing = service.findAll();
        if (!existing.isEmpty()) {
            log.info("Service definitions already seeded ({} found)", existing.size());
            return;
        }

        log.info("Seeding default service definitions");
        service.saveAll(List.of(
                createDef("LIVRAISON", "Livraison", 15.00, 60),
                createDef("INSTALLATION", "Installation", 50.00, 120),
                createDef("MAINTENANCE", "Maintenance", 30.00, 90),
                createDef("SERVICE", "Service", 25.00, 45)
        ));
        log.info("Default service definitions seeded");
    }

    private ServiceDefinitionJpa createDef(String code, String label, double price, int duration) {
        ServiceDefinitionJpa def = new ServiceDefinitionJpa();
        def.setId("SRV_" + code);
        def.setCode(code);
        def.setLabel(label);
        def.setDefaultUnitPrice(price);
        def.setUnit("PRESTATION");
        def.setTaxable(true);
        def.setActive(true);
        def.setBillable(true);
        def.setMandatory(false);
        def.setSortOrder(0);
        def.setEstimatedDurationMinutes(duration);
        def.setCreatedAt(java.time.LocalDateTime.now());
        def.setUpdatedAt(java.time.LocalDateTime.now());
        return def;
    }
}
