package ch.sghaier.mystocky.domain.entity;

import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUnitConversionRuleRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
public class CompositeKeyIntegrationTest {

    @Autowired
    private JpaProductRepository productRepository;

    @Autowired
    private JpaProductUnitRepository productUnitRepository;

    @Autowired
    private JpaUnitConversionRuleRepository conversionRuleRepository;

    private ProductJpa product1;
    private ProductJpa product2;

    @BeforeEach
    public void setup() {
        product1 = new ProductJpa();
        product1.setId("P1-" + System.currentTimeMillis());
        product1.setNom("Product 1");
        product1.setDateCreation(LocalDateTime.now());
        product1.setDateModification(LocalDateTime.now());
        product1 = productRepository.save(product1);

        product2 = new ProductJpa();
        product2.setId("P2-" + System.currentTimeMillis());
        product2.setNom("Product 2");
        product2.setDateCreation(LocalDateTime.now());
        product2.setDateModification(LocalDateTime.now());
        product2 = productRepository.save(product2);
    }

    @AfterEach
    public void cleanup() {
        productUnitRepository.deleteAll();
        conversionRuleRepository.deleteAll();
        productRepository.deleteAll();
    }

    @Test
    public void testProductUnitUniqueConstraint() {
        // First insertion for P1 + carton should succeed
        ProductUnitJpa u1 = new ProductUnitJpa();
        u1.setProduct(product1);
        u1.setUnitName("carton");
        productUnitRepository.saveAndFlush(u1);

        // Second insertion for P1 + carton should fail
        ProductUnitJpa u2 = new ProductUnitJpa();
        u2.setProduct(product1);
        u2.setUnitName("carton");
        
        assertThrows(DataIntegrityViolationException.class, () -> {
            productUnitRepository.saveAndFlush(u2);
        });

        // Insertion for P2 + carton should succeed (different product)
        ProductUnitJpa u3 = new ProductUnitJpa();
        u3.setProduct(product2);
        u3.setUnitName("carton");
        assertDoesNotThrow(() -> {
            productUnitRepository.saveAndFlush(u3);
        });
    }

    @Test
    public void testUnitConversionRuleUniqueConstraint() {
        // First insertion P1: carton -> piece should succeed
        UnitConversionRuleJpa r1 = new UnitConversionRuleJpa();
        r1.setProductId(product1.getId());
        r1.setFromUnit("carton");
        r1.setToUnit("piece");
        r1.setFactor(12.0);
        conversionRuleRepository.saveAndFlush(r1);

        // Second insertion P1: carton -> piece should fail
        UnitConversionRuleJpa r2 = new UnitConversionRuleJpa();
        r2.setProductId(product1.getId());
        r2.setFromUnit("carton");
        r2.setToUnit("piece");
        r2.setFactor(10.0);

        assertThrows(DataIntegrityViolationException.class, () -> {
            conversionRuleRepository.saveAndFlush(r2);
        });

        // Inverse insertion P1: piece -> carton should succeed
        UnitConversionRuleJpa r3 = new UnitConversionRuleJpa();
        r3.setProductId(product1.getId());
        r3.setFromUnit("piece");
        r3.setToUnit("carton");
        r3.setFactor(0.0833);
        assertDoesNotThrow(() -> {
            conversionRuleRepository.saveAndFlush(r3);
        });

        // Insertion P2: carton -> piece should succeed
        UnitConversionRuleJpa r4 = new UnitConversionRuleJpa();
        r4.setProductId(product2.getId());
        r4.setFromUnit("carton");
        r4.setToUnit("piece");
        r4.setFactor(12.0);
        assertDoesNotThrow(() -> {
            conversionRuleRepository.saveAndFlush(r4);
        });
    }
}
