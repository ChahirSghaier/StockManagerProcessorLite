package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
public class ProductIdentityIntegrationTest {

    @Autowired
    private JpaProductRepository productRepository;

    @BeforeEach
    public void setup() {
        productRepository.deleteAll();
    }

    @AfterEach
    public void cleanup() {
        productRepository.deleteAll();
    }

    private ProductJpa buildProduct(String sku, String nom, String codeBarres) {
        ProductJpa p = new ProductJpa();
        p.setId(UUID.randomUUID().toString());
        p.setSku(sku);
        p.setNom(nom);
        p.setCodeBarres(codeBarres);
        p.setDateCreation(LocalDateTime.now());
        p.setDateModification(LocalDateTime.now());
        p.setActif(true);
        p.setStatut("EN_STOCK");
        return p;
    }

    @Test
    public void testSkuUniquenessConstraint() {
        // P1 / SKU-001 -> OK
        ProductJpa p1 = buildProduct("SKU-001", "Laptop A", "BARCODE-A");
        assertDoesNotThrow(() -> {
            productRepository.saveAndFlush(p1);
        });

        // P2 / SKU-002 -> OK
        ProductJpa p2 = buildProduct("SKU-002", "Laptop B", "BARCODE-B");
        assertDoesNotThrow(() -> {
            productRepository.saveAndFlush(p2);
        });

        // P3 / SKU-001 -> REJECTED (Same SKU as P1)
        ProductJpa p3 = buildProduct("SKU-001", "Laptop C", "BARCODE-C");
        assertThrows(DataIntegrityViolationException.class, () -> {
            productRepository.saveAndFlush(p3);
        });

        // Same name + different SKU -> OK
        ProductJpa p4 = buildProduct("SKU-003", "Laptop A", "BARCODE-D");
        assertDoesNotThrow(() -> {
            productRepository.saveAndFlush(p4);
        });

        // Same barcode + different SKU -> OK
        ProductJpa p5 = buildProduct("SKU-004", "Laptop E", "BARCODE-A");
        assertDoesNotThrow(() -> {
            productRepository.saveAndFlush(p5);
        });
    }
}
