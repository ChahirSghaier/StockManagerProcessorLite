package ch.sghaier.mystocky.inventory.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.stereotype.Component;
import jakarta.annotation.PostConstruct;
import java.util.List;

@Component
public class ReadBoundaryReporter {
    private static final Logger log = LoggerFactory.getLogger(ReadBoundaryReporter.class);
    private final ApplicationContext ctx;

    @Autowired
    public ReadBoundaryReporter(ApplicationContext ctx) {
        this.ctx = ctx;
    }

    @PostConstruct
    public void report() {
        var allBeans = ctx.getBeansWithAnnotation(ReadDomain.class);
        if (allBeans.isEmpty()) {
            log.warn("[ReadBoundary] 0 beans annotated with @ReadDomain — read boundary intent is undocumented");
            return;
        }
        log.info("[ReadBoundary] === Read Domain Topology Report ===");
        for (var entry : allBeans.entrySet()) {
            var bean = entry.getValue();
            var ann = bean.getClass().getAnnotation(ReadDomain.class);
            if (ann == null) continue;
            log.info("[ReadBoundary]   {} -> {} ({})",
                entry.getKey(), ann.value(),
                ann.description().isEmpty() ? "no description" : ann.description());
        }
        log.info("[ReadBoundary] === End Report ===");
    }

    public void auditReadSource(String beanName, ReadDomainType expectedDomain, String actualDataSource) {
        var bean = ctx.getBeansWithAnnotation(ReadDomain.class).get(beanName);
        if (bean == null) return;
        var ann = bean.getClass().getAnnotation(ReadDomain.class);
        if (ann != null && ann.value() != expectedDomain) {
            log.warn("[ReadBoundary] CROSS-DOMAIN READ: {} is marked {} but reads from {} (expected {})",
                beanName, ann.value(), actualDataSource, expectedDomain);
        }
    }
}
