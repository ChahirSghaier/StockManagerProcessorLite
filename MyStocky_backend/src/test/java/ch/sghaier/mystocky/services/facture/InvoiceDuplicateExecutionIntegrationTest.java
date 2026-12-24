package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.MyStockyApplication;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = MyStockyApplication.class, webEnvironment = SpringBootTest.WebEnvironment.NONE)
class InvoiceDuplicateExecutionIntegrationTest {

    @Autowired
    private JpaStockMovementRepository stockMovementRepository;

    @Autowired
    private JpaProductRepository productRepository;

    @Autowired
    private JpaStockLocationRepository locationRepository;

    @Autowired
    private StockWorkflowFacade stockWorkflowFacade;

    private String productId;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "test-user", null,
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
                )
        );

        productId = "prod-dup-" + UUID.randomUUID();
        ProductJpa product = new ProductJpa();
        product.setId(productId);
        product.setSku("SKU-DUP");
        product.setNom("Produit Test Idempotence");
        product.setBaseUnit("piece");
        product.setActif(true);
        productRepository.save(product);

        if (locationRepository.findByCode("MAGASIN").isEmpty()) {
            StockLocationJpa loc = new StockLocationJpa();
            loc.setId(UUID.randomUUID().toString());
            loc.setCode("MAGASIN");
            loc.setLabel("Magasin Principal");
            loc.setType(LocationType.STORE);
            loc.setKind(LocationKind.STORAGE_AREA);
            loc.setActive(true);
            loc.setDisplayOrder(0);
            loc.setCreatedAt(LocalDateTime.now());
            loc.setUpdatedAt(LocalDateTime.now());
            locationRepository.save(loc);
        }
    }

    @Test
    void duplicate_stock_command_execution_with_same_source_reference_is_idempotent() {
        String sourceRef = "FAC-IDEM-" + UUID.randomUUID();

        StockEntryRequest entryRequest = new StockEntryRequest(
                productId,
                "MAGASIN",
                10.0,
                "piece",
                "invoice-purchase",
                sourceRef,
                "idempotency test"
        );

        // First call — should create a movement
        stockWorkflowFacade.entryBatch(List.of(entryRequest));
        long countFirst = stockMovementRepository.count();
        assertTrue(countFirst > 0, "First call should create at least one stock movement");

        // Second call with same sourceReference — should be idempotent (no new movement)
        stockWorkflowFacade.entryBatch(List.of(entryRequest));
        long countSecond = stockMovementRepository.count();

        assertEquals(countFirst, countSecond,
                "No duplicate stock movement should be created on duplicate execution with same sourceReference");
    }
}
