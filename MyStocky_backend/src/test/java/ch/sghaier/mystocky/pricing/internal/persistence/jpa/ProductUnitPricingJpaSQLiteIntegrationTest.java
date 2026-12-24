package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import ch.sghaier.mystocky.config.SQLiteDialect;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitPriceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitPriceRepository;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.pricing.domain.ProductUnitPricing;
import ch.sghaier.mystocky.pricing.api.ProductUnitPricingPort;
import ch.sghaier.mystocky.product.internal.jpa.JpaProductAdapter;
import ch.sghaier.mystocky.product.internal.jpa.ProductJpaMapper;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import ch.sghaier.mystocky.services.database.V37_ProductUnitPricingMoneyV2Migration;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.hibernate.SessionFactory;
import org.hibernate.boot.MetadataSources;
import org.hibernate.boot.registry.StandardServiceRegistry;
import org.hibernate.boot.registry.StandardServiceRegistryBuilder;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;

import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class ProductUnitPricingJpaSQLiteIntegrationTest {
    private static final String PRODUCT_ID = "unit-pricing-product";
    private static final Currency TND = new Currency("TND");
    private static final MoneyCanonicalizer CANONICALIZER =
            new MoneyCanonicalizer(CurrencyScalePolicy.v1());

    @Test
    void realJpaAdapterRoundTripsExactValuesAndRollsBackReplacementFailure(@TempDir Path directory) throws Exception {
        Path database = directory.resolve("unit-pricing-jpa.sqlite");
        StandardServiceRegistry registry = new StandardServiceRegistryBuilder()
                .applySetting("jakarta.persistence.jdbc.driver", "org.sqlite.JDBC")
                .applySetting("jakarta.persistence.jdbc.url", "jdbc:sqlite:" + database.toAbsolutePath())
                .applySetting("hibernate.connection.driver_class", "org.sqlite.JDBC")
                .applySetting("hibernate.connection.url", "jdbc:sqlite:" + database.toAbsolutePath())
                .applySetting("hibernate.dialect", SQLiteDialect.class.getName())
                .applySetting("hibernate.hbm2ddl.auto", "create-drop")
                .applySetting("hibernate.show_sql", "false")
                .build();

        try (SessionFactory sessionFactory = new MetadataSources(registry)
                .addAnnotatedClass(ProductJpa.class)
                .addAnnotatedClass(ProductUnitPriceJpa.class)
                .buildMetadata()
                .buildSessionFactory()) {
            try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
                new V37_ProductUnitPricingMoneyV2Migration().migrate(connection);
            }

            EntityManager entityManager = sessionFactory.createEntityManager();
            try {
                JpaRepositoryFactory repositories = new JpaRepositoryFactory(entityManager);
                JpaProductRepository products = repositories.getRepository(JpaProductRepository.class);
                JpaProductUnitPriceRepository unitPrices = repositories.getRepository(JpaProductUnitPriceRepository.class);
                JpaProductUnitPricingAdapter adapter = new JpaProductUnitPricingAdapter(products, unitPrices);
                JpaProductAdapter legacyPricing = new JpaProductAdapter(products,
                        mock(JpaCategoryRepository.class), mock(JpaStockBalanceRepository.class),
                        mock(JpaStockMovementRepository.class), new ProductJpaMapper(new ObjectMapper()),
                        mock(ProductJsonParser.class));

                entityManager.getTransaction().begin();
                ProductJpa product = new ProductJpa();
                product.setId(PRODUCT_ID);
                product.setDevise("TND");
                product.setBaseUnit("piece");
                product.setPricingSchemaVersion(2);
                product.setUnitPricingSchemaVersion(1);
                product.setPrixAchat(new BigDecimal("3.000"));
                product.setPrixVente(new BigDecimal("4.000"));
                product.setAttributs("{\"unitPricing\":{\"vente\":{\"piece\":4.000,\"box\":9.123},"
                        + "\"achat\":{\"case\":8.001}}}");
                products.saveAndFlush(product);
                entityManager.getTransaction().commit();

                ProductPricing legacyRead = legacyPricing.findByProductId(new ProductId(PRODUCT_ID));
                assertEquals(new BigDecimal("9.123"), legacyRead.configuredSalePrices()
                        .get(new Unit("box")).amount());
                assertEquals(new BigDecimal("8.001"), legacyRead.configuredPurchasePrices()
                        .get(new Unit("case")).amount());
                entityManager.getTransaction().begin();
                legacyPricing.save(new ProductId(PRODUCT_ID), legacyRead, new Unit("piece"));
                entityManager.getTransaction().commit();
                entityManager.clear();
                String preservedLegacyJson = products.findById(PRODUCT_ID).orElseThrow().getAttributs();

                Map<Unit, Money> sales = new LinkedHashMap<>();
                sales.put(new Unit("zero"), money("0.000", PriceBasis.TTC));
                sales.put(new Unit("milli"), money("0.001", PriceBasis.TTC));
                sales.put(new Unit("one"), money("1.001", PriceBasis.TTC));
                sales.put(new Unit("ten"), money("10.001", PriceBasis.TTC));
                sales.put(new Unit("ten-scale"), money("10.000", PriceBasis.TTC));
                sales.put(new Unit("max"), money(BigDecimal.valueOf(Long.MAX_VALUE, 3), PriceBasis.TTC));
                Map<Unit, Money> purchases = Map.of(new Unit("case"), money("2.005", PriceBasis.HT));

                entityManager.getTransaction().begin();
                adapter.replaceV2(new ProductId(PRODUCT_ID), new ProductUnitPricing(TND, sales, purchases));
                entityManager.getTransaction().commit();
                entityManager.clear();

                ProductUnitPricingPort.Snapshot readBack = adapter.findByProductId(new ProductId(PRODUCT_ID))
                        .orElseThrow();
                assertEquals(2, readBack.schemaVersion());
                assertEquals(TND, readBack.currency());
                assertEquals("0.000", readBack.salePrices().get(new Unit("zero")).amount().toPlainString());
                assertEquals("0.001", readBack.salePrices().get(new Unit("milli")).amount().toPlainString());
                assertEquals("1.001", readBack.salePrices().get(new Unit("one")).amount().toPlainString());
                assertEquals("10.001", readBack.salePrices().get(new Unit("ten")).amount().toPlainString());
                assertEquals("10.000", readBack.salePrices().get(new Unit("ten-scale")).amount().toPlainString());
                assertEquals(3, readBack.salePrices().get(new Unit("ten-scale")).amount().scale());
                assertEquals(Long.MAX_VALUE, readBack.salePrices().get(new Unit("max")).amount()
                        .movePointRight(3).longValueExact());
                assertEquals(PriceBasis.TTC, readBack.salePrices().get(new Unit("ten")).priceBasis());
                assertEquals(PriceBasis.HT, readBack.purchasePrices().get(new Unit("case")).priceBasis());

                ProductPricing v2LegacyRead = legacyPricing.findByProductId(new ProductId(PRODUCT_ID));
                assertTrue(v2LegacyRead.configuredSalePrices().isEmpty(),
                        "v2 products must not fall back to stale sale prices in attributes JSON");
                assertTrue(v2LegacyRead.configuredPurchasePrices().isEmpty(),
                        "v2 products must not fall back to stale purchase prices in attributes JSON");

                assertSqliteIntegerAndZero(database);
                int rowsBeforeOverflow = rowCount(database);
                Map<Unit, Money> overflow = new LinkedHashMap<>();
                overflow.put(new Unit("another-valid"), money("3.000", PriceBasis.TTC));
                overflow.put(new Unit("overflow"), money("999999999999999999.999", PriceBasis.TTC));
                entityManager.getTransaction().begin();
                assertThrows(RuntimeException.class, () -> adapter.replaceV2(new ProductId(PRODUCT_ID),
                        new ProductUnitPricing(TND, overflow, Map.of())));
                entityManager.getTransaction().rollback();
                assertEquals(rowsBeforeOverflow, rowCount(database));

                try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
                     var statement = connection.createStatement()) {
                    statement.execute("CREATE TRIGGER fail_unit_price_insert BEFORE INSERT ON product_unit_pricing "
                            + "WHEN NEW.product_id = '" + PRODUCT_ID + "' "
                            + "BEGIN SELECT RAISE(ABORT, 'injected unit price failure'); END");
                }
                entityManager.clear();
                entityManager.getTransaction().begin();
                assertThrows(RuntimeException.class, () -> adapter.replaceV2(new ProductId(PRODUCT_ID),
                        new ProductUnitPricing(TND,
                                Map.of(new Unit("replacement"), money("7.777", PriceBasis.TTC)), Map.of())));
                entityManager.getTransaction().rollback();
                entityManager.clear();

                ProductUnitPricingPort.Snapshot afterRollback = adapter.findByProductId(new ProductId(PRODUCT_ID))
                        .orElseThrow();
                assertEquals(readBack.salePrices(), afterRollback.salePrices());
                assertEquals(readBack.purchasePrices(), afterRollback.purchasePrices());
                assertEquals(2, products.findById(PRODUCT_ID).orElseThrow().getUnitPricingSchemaVersion());
                assertEquals(rowsBeforeOverflow, rowCount(database));

                entityManager.getTransaction().begin();
                adapter.replaceV2(new ProductId(PRODUCT_ID), new ProductUnitPricing(TND, Map.of(), Map.of()));
                entityManager.getTransaction().commit();
                entityManager.clear();
                ProductUnitPricingPort.Snapshot afterClear = adapter.findByProductId(new ProductId(PRODUCT_ID))
                        .orElseThrow();
                assertTrue(afterClear.salePrices().isEmpty());
                assertTrue(afterClear.purchasePrices().isEmpty());
                ProductPricing afterClearLegacyRead = legacyPricing.findByProductId(new ProductId(PRODUCT_ID));
                assertTrue(afterClearLegacyRead.configuredSalePrices().isEmpty(),
                        "CLEAR in v2 must not reveal historical sale prices from JSON");
                assertTrue(afterClearLegacyRead.configuredPurchasePrices().isEmpty(),
                        "CLEAR in v2 must not reveal historical purchase prices from JSON");
                assertEquals(preservedLegacyJson, products.findById(PRODUCT_ID).orElseThrow().getAttributs(),
                        "the compatibility JSON is preserved but no longer authoritative for v2");

                entityManager.getTransaction().begin();
                legacyPricing.save(new ProductId(PRODUCT_ID), afterClearLegacyRead, new Unit("piece"));
                entityManager.getTransaction().commit();
                entityManager.clear();
                assertEquals(preservedLegacyJson, products.findById(PRODUCT_ID).orElseThrow().getAttributs(),
                        "legacy pricing saves must not rewrite JSON after the product enters schema v2");
                assertTrue(adapter.findByProductId(new ProductId(PRODUCT_ID)).orElseThrow()
                        .salePrices().isEmpty());
            } finally {
                if (entityManager.getTransaction().isActive()) entityManager.getTransaction().rollback();
                entityManager.close();
            }
        } finally {
            StandardServiceRegistryBuilder.destroy(registry);
        }
    }

    private Money money(String amount, PriceBasis basis) {
        return money(new BigDecimal(amount), basis);
    }

    private Money money(BigDecimal amount, PriceBasis basis) {
        return CANONICALIZER.canonicalizeExact(new Money(amount, TND, basis));
    }

    private void assertSqliteIntegerAndZero(Path database) throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             PreparedStatement query = connection.prepareStatement("SELECT amount_minor, typeof(amount_minor) "
                     + "FROM product_unit_pricing WHERE product_id = ? AND unit_code = ?")) {
            query.setString(1, PRODUCT_ID);
            query.setString(2, "zero");
            try (ResultSet row = query.executeQuery()) {
                assertTrue(row.next());
                assertEquals(0L, row.getLong(1));
                assertEquals("integer", row.getString(2));
            }
        }
    }

    private int rowCount(Path database) throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             var statement = connection.createStatement();
             ResultSet row = statement.executeQuery("SELECT count(*) FROM product_unit_pricing WHERE product_id = '"
                     + PRODUCT_ID + "'")) {
            assertTrue(row.next());
            return row.getInt(1);
        }
    }
}
