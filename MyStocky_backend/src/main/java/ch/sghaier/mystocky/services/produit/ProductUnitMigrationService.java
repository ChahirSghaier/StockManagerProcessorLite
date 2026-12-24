package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class ProductUnitMigrationService {

    private final JpaProductRepository productRepository;
    private final JpaProductUnitRepository productUnitRepository;

    @PostConstruct
    @Transactional
    public void migrateMissingProductUnits() {
        long start = System.currentTimeMillis();
        List<ProductJpa> allProducts = productRepository.findAll();
        int scanned = allProducts.size();
        int alreadyOk = 0;
        List<String> repaired = new ArrayList<>();

        for (ProductJpa product : allProducts) {
            List<ProductUnitJpa> existingUnits = productUnitRepository.findByProduct_Id(product.getId());
            if (!existingUnits.isEmpty()) {
                alreadyOk++;
                continue;
            }

            String baseUnit = resolveBaseUnit(product);
            ProductUnitJpa unit = new ProductUnitJpa();
            unit.setProduct(product);
            unit.setUnitName(baseUnit);
            unit.setUnitType("STANDARD");
            unit.setSortOrder(0);
            unit.setMinQuantity(0.0);
            unit.setCreatedAt(LocalDateTime.now());
            unit.setUpdatedAt(LocalDateTime.now());
            productUnitRepository.save(unit);
            repaired.add(product.getId() + " (sku=" + product.getSku() + ", baseUnit=" + baseUnit + ")");
        }

        long durationMs = System.currentTimeMillis() - start;
        log.info("ProductUnit migration: scanned={} ok={} repaired={} duration={}ms",
                scanned, alreadyOk, repaired.size(), durationMs);
        if (!repaired.isEmpty()) {
            log.warn("Products without ProductUnitJpa (repaired):");
            repaired.forEach(id -> log.warn("  -> {}", id));
        }
    }

    private static String resolveBaseUnit(ProductJpa product) {
        return UnitNormalizer.normalize(product.getBaseUnit());
    }
}
