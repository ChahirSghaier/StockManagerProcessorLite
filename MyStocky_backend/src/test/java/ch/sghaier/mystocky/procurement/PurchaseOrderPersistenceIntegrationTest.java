package ch.sghaier.mystocky.procurement;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductPricingJpa;
import ch.sghaier.mystocky.procurement.api.dto.PurchaseOrderLineResponse;
import ch.sghaier.mystocky.procurement.api.dto.PurchaseOrderResponse;
import ch.sghaier.mystocky.procurement.application.CreatePurchaseOrderCommand;
import ch.sghaier.mystocky.procurement.application.CreatePurchaseOrderUseCase;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrder;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderId;
import ch.sghaier.mystocky.procurement.domain.PurchaseOrderLine;
import ch.sghaier.mystocky.procurement.domain.Supplier;
import ch.sghaier.mystocky.procurement.domain.SupplierId;
import ch.sghaier.mystocky.procurement.internal.PurchaseOrderRepository;
import ch.sghaier.mystocky.procurement.internal.SupplierRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import ch.sghaier.mystocky.domain.jparepo.JpaProductPricingRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.returns.api.ReturnRepositoryPort;
import ch.sghaier.mystocky.returns.internal.InMemoryReturnOrderRepository;
import javax.sql.DataSource;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@SpringBootTest(classes = PurchaseOrderPersistenceIntegrationTest.TestConfig.class)
@ActiveProfiles("jpa")
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:sqlite:file:purchase_order_snapshot_test?mode=memory&cache=shared",
    "spring.datasource.driver-class-name=org.sqlite.JDBC",
    "spring.jpa.database-platform=ch.sghaier.mystocky.config.SQLiteDialect",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.sql.init.mode=never"
})
class PurchaseOrderPersistenceIntegrationTest {

    @SpringBootConfiguration
    @EnableAutoConfiguration
    @Import({
        ch.sghaier.mystocky.config.JpaConfig.class,
        ch.sghaier.mystocky.fiscal.currency.CurrencyRegistry.class,
        ch.sghaier.mystocky.services.CompanyConfigService.class,
        ch.sghaier.mystocky.procurement.application.CreatePurchaseOrderUseCase.class,
        ch.sghaier.mystocky.procurement.internal.CompanyPurchaseOrderDefaultsAdapter.class,
        ch.sghaier.mystocky.procurement.internal.JpaPurchaseOrderRepositoryAdapter.class,
        ch.sghaier.mystocky.procurement.internal.JpaSupplierRepositoryAdapter.class
    })
    static class TestConfig {

        @Bean
        public ReturnRepositoryPort returnRepositoryPort() {
            return new InMemoryReturnOrderRepository();
        }

        @Bean
        public PurchaseOrderPersistenceTestHelper persistenceTestHelper(
            JpaProductRepository productRepository,
            JpaProductPricingRepository productPricingRepository
        ) {
            return new PurchaseOrderPersistenceTestHelper(productRepository, productPricingRepository);
        }
    }

    static class PurchaseOrderPersistenceTestHelper {

        private final JpaProductRepository productRepository;
        private final JpaProductPricingRepository productPricingRepository;

        public PurchaseOrderPersistenceTestHelper(
            JpaProductRepository productRepository,
            JpaProductPricingRepository productPricingRepository
        ) {
            this.productRepository = productRepository;
            this.productPricingRepository = productPricingRepository;
        }

        @Transactional
        public ProductPricingJpa createProductAndPricing(String productId, String sku, double prixAchat, Double tauxTva) {
            ProductJpa product = new ProductJpa();
            product.setId(productId);
            product.setSku(sku);
            product.setActif(Boolean.TRUE);
            ProductJpa savedProduct = productRepository.save(product);

            ProductPricingJpa pricing = new ProductPricingJpa();
            pricing.setProduct(savedProduct);
            pricing.setPrixAchat(prixAchat);
            pricing.setTvaApplicable(Boolean.TRUE);
            pricing.setTauxTva(tauxTva);
            return productPricingRepository.save(pricing);
        }

        @Transactional
        public ProductPricingJpa updatePricing(ProductPricingJpa pricing, double prixAchat, Double tauxTva) {
            ProductPricingJpa managedPricing = productPricingRepository.findById(pricing.getProductId())
                .orElseThrow(() -> new IllegalStateException("Product pricing not found: " + pricing.getProductId()));
            managedPricing.setPrixAchat(prixAchat);
            managedPricing.setTauxTva(tauxTva);
            managedPricing.setTvaApplicable(Boolean.TRUE);
            return productPricingRepository.save(managedPricing);
        }
    }

    @Autowired
    private CreatePurchaseOrderUseCase createPurchaseOrder;

    @Autowired
    private PurchaseOrderRepository purchaseOrderRepository;

    @Autowired
    private SupplierRepository supplierRepository;

    @Autowired
    private PurchaseOrderPersistenceTestHelper persistenceTestHelper;

    @Autowired
    private DataSource dataSource;

    @Test
    void persistsFinancialSnapshotAcrossReload() {
        Supplier supplier = new Supplier(SupplierId.generate(), "Acme Supplier", "ACME");
        supplierRepository.save(supplier);

        ProductPricingJpa pricing = persistenceTestHelper.createProductAndPricing(
            "PROD-001",
            "PROD-001",
            100.0,
            19.0
        );

        PurchaseOrder createdOrder = createPurchaseOrder.execute(new CreatePurchaseOrderCommand(
            supplier.id(),
            "WH-01",
            "EUR",
            List.of(new CreatePurchaseOrderCommand.Line(
                "PROD-001",
                "UNIT",
                10.0,
                new BigDecimal("100.00"),
                "PERCENTAGE",
                new BigDecimal("10.00"),
                true,
                new BigDecimal("19.00")
            )),
            "user-1"
        ));
        PurchaseOrderId id = createdOrder.id();

        PurchaseOrder created = purchaseOrderRepository.findById(id);
        assertNotNull(created);
        assertEquals("EUR", created.currency());

        PurchaseOrderLine line = created.lines().get(0);
        assertEquals(0, new BigDecimal("100.00").compareTo(line.unitPriceHT()));
        assertEquals(0, new BigDecimal("10.00").compareTo(line.discountValue()));
        assertEquals(0, new BigDecimal("19.00").compareTo(line.vatRate()));
        assertEquals(0, new BigDecimal("1071.00").compareTo(line.totalTTC()));

        ProductPricingJpa updatedPricing = persistenceTestHelper.updatePricing(pricing, 150.0, 20.0);

        PurchaseOrder reloaded = purchaseOrderRepository.findById(id);
        assertNotNull(reloaded);

        PurchaseOrderResponse response = PurchaseOrderResponse.from(reloaded);
        PurchaseOrderLineResponse lineResponse = response.lines().get(0);

        assertEquals("EUR", response.currency());
        assertEquals("PROD-001", lineResponse.productId());
        assertEquals("UNIT", lineResponse.unit());
        assertEquals(0, new BigDecimal("100.00").compareTo(lineResponse.unitPriceHT()));
        assertEquals(0, new BigDecimal("1000.00").compareTo(lineResponse.grossHT()));
        assertEquals(0, new BigDecimal("10.00").compareTo(lineResponse.discountValue()));
        assertEquals(0, new BigDecimal("100.00").compareTo(lineResponse.discountAmount()));
        assertEquals(0, new BigDecimal("900.00").compareTo(lineResponse.netHT()));
        assertEquals(0, new BigDecimal("171.00").compareTo(lineResponse.vatAmount()));
        assertEquals(0, new BigDecimal("1071.00").compareTo(lineResponse.totalTTC()));
        assertEquals(true, lineResponse.vatApplicable());
        assertNotEquals(updatedPricing.getPrixAchat(), lineResponse.unitPriceHT().doubleValue());
        assertNotEquals(updatedPricing.getTauxTva(), lineResponse.vatRate().doubleValue());
    }

    @Test
    void defaultsCurrencyToCompanyCurrencyWhenNotProvided() {
        Supplier supplier = new Supplier(SupplierId.generate(), "Default Currency Supplier", "DEFCUR");
        supplierRepository.save(supplier);

        PurchaseOrder createdOrder = createPurchaseOrder.execute(new CreatePurchaseOrderCommand(
            supplier.id(),
            "WH-01",
            null,
            List.of(new CreatePurchaseOrderCommand.Line(
                "PROD-001",
                "UNIT",
                1.0,
                new BigDecimal("10.00"),
                "NONE",
                null,
                false,
                null
            )),
            "user-1"
        ));

        PurchaseOrder created = purchaseOrderRepository.findById(createdOrder.id());
        assertNotNull(created);
        assertEquals("TND", created.currency());
    }

    @Test
    void rejectsInvalidCurrency() {
        Supplier supplier = new Supplier(SupplierId.generate(), "Invalid Currency Supplier", "INVCUR");
        supplierRepository.save(supplier);

        IllegalArgumentException ex = org.junit.jupiter.api.Assertions.assertThrows(
            IllegalArgumentException.class,
            () -> createPurchaseOrder.execute(new CreatePurchaseOrderCommand(
                supplier.id(),
                "WH-01",
                "EURL",
                List.of(new CreatePurchaseOrderCommand.Line(
                    "PROD-001",
                    "UNIT",
                    1.0,
                    new BigDecimal("10.00"),
                    "NONE",
                    null,
                    false,
                    null
                )),
                "user-1"
            ))
        );
        assertEquals("Unsupported currency: EURL", ex.getMessage());
    }

    @Test
    void purchaseOrderLinesShouldHavePurchaseOrderForeignKeyInSchema() throws Exception {
        try (Connection connection = dataSource.getConnection();
             Statement statement = connection.createStatement();
             ResultSet resultSet = statement.executeQuery("PRAGMA foreign_key_list('purchase_order_lines')")) {
            assertNotNull(resultSet);
            boolean found = false;
            while (resultSet.next()) {
                if ("purchase_orders".equals(resultSet.getString(3))
                    && "purchase_order_id".equals(resultSet.getString(4))
                    && ("id".equals(resultSet.getString(5)) || resultSet.getString(5) == null)) {
                    found = true;
                    break;
                }
            }
            assertEquals(true, found, "purchase_order_lines should have a foreign key to purchase_orders");
        }
    }
}
