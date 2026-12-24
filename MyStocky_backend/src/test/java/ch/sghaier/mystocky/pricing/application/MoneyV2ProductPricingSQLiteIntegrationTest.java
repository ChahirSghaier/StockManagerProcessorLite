package ch.sghaier.mystocky.pricing.application;

import ch.sghaier.mystocky.config.SQLiteDialect;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.pricing.domain.tax.TaxResolutionException;
import ch.sghaier.mystocky.pricing.internal.persistence.jpa.JpaPurchaseTaxResolutionAdapter;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.pricing.internal.persistence.jpa.JpaMoneyV2ProductPricingAdapter;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.services.database.V30_MoneyV2ProductPricingConstraintsMigration;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MoneyV2ProductPricingSQLiteIntegrationTest {
    @Test
    void useCaseAndJpaAdapterPersistExactMinorUnitsWithoutLegacyFallback(@TempDir Path temporaryDirectory)
            throws Exception {
        Path database = temporaryDirectory.resolve("money-v2-products.sqlite");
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
                .addAnnotatedClass(CompanySettingsJpa.class)
                .buildMetadata()
                .buildSessionFactory()) {
            try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
                new V30_MoneyV2ProductPricingConstraintsMigration().migrate(connection);
            }
            EntityManager entityManager = sessionFactory.createEntityManager();
            try {
                JpaProductRepository repository = new JpaRepositoryFactory(entityManager)
                        .getRepository(JpaProductRepository.class);
                JpaCompanySettingsRepository settingsRepository = new JpaRepositoryFactory(entityManager)
                        .getRepository(JpaCompanySettingsRepository.class);
                MoneyV2ProductPricingUseCase useCase = new MoneyV2ProductPricingUseCase(
                        new JpaMoneyV2ProductPricingAdapter(repository),
                        new JpaPurchaseTaxResolutionAdapter(repository, settingsRepository,
                                new FiscalLocalizationRegistry()));

                entityManager.getTransaction().begin();
                CompanySettingsJpa fiscalSettings = new CompanySettingsJpa();
                fiscalSettings.setId("money-v2-fiscal-settings");
                fiscalSettings.setCompanyName("Money v2 test company");
                fiscalSettings.setCountry("TN");
                fiscalSettings.setFiscalCountry("TN");
                settingsRepository.saveAndFlush(fiscalSettings);
                ProductJpa legacy = product("money-v2-product", new BigDecimal("12.34"),
                        new BigDecimal("20.00"), 1);
                legacy.setTauxTva(new BigDecimal("0.19"));
                legacy.setTaxCode("TVA_19");
                repository.saveAndFlush(legacy);
                entityManager.getTransaction().commit();

                entityManager.clear();
                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult legacyResult = useCase.read(new ProductId("money-v2-product"));
                assertEquals(1, legacyResult.pricingSchemaVersion());
                assertEquals(PriceBasis.LEGACY_UNKNOWN,
                        legacyResult.historicalLegacy().purchasePrice().orElseThrow().priceBasis());
                assertNull(legacyResult.saleTaxProjection());
                entityManager.getTransaction().commit();

                entityManager.getTransaction().begin();
                ProductJpa managedWithoutMoney = repository.findById("money-v2-product").orElseThrow();
                managedWithoutMoney.setPricingSchemaVersion(2);
                repository.saveAndFlush(managedWithoutMoney);
                entityManager.getTransaction().commit();
                entityManager.clear();

                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult incomplete = useCase.read(new ProductId("money-v2-product"));
                assertEquals(2, incomplete.pricingSchemaVersion());
                assertTrue(incomplete.pricing().purchasePrice().isEmpty());
                assertTrue(incomplete.pricing().baseSalePrice().isEmpty());
                assertEquals("12.34", incomplete.historicalLegacy().purchasePrice().orElseThrow()
                        .amount().toPlainString());
                entityManager.getTransaction().commit();

                Money purchase = new Money(BigDecimal.valueOf(9007199254740993L, 3),
                        new Currency("TND"), PriceBasis.HT);
                Money sale = new Money(new BigDecimal("10.000"), new Currency("TND"), PriceBasis.TTC);
                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult written = useCase.execute(new MoneyV2ProductPricingCommand(
                        new ProductId("money-v2-product"), PriceMutation.set(purchase), PriceMutation.set(sale)));
                entityManager.getTransaction().commit();

                assertEquals("9007199254740.993", written.pricing().purchasePrice().orElseThrow()
                        .amount().toPlainString());
                assertEquals("10.000", written.pricing().baseSalePrice().orElseThrow().amount().toPlainString());
                assertEquals("8.403", written.saleTaxProjection().saleHt().amount().toPlainString());
                assertEquals("10.000", written.saleTaxProjection().recalculatedTtcAmount().toPlainString());
                assertTrue(written.saleTaxProjection().reproducesReferenceTtc());

                entityManager.clear();
                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult readBack = useCase.read(new ProductId("money-v2-product"));
                ProductJpa persistedProduct = repository.findById("money-v2-product").orElseThrow();
                assertEquals("9007199254740.993", readBack.pricing().purchasePrice().orElseThrow()
                        .amount().toPlainString());
                assertEquals("10.000", readBack.pricing().baseSalePrice().orElseThrow().amount().toPlainString());
                assertEquals(0, new BigDecimal("12.34").compareTo(persistedProduct.getPrixAchat()));
                assertEquals(0, new BigDecimal("20.00").compareTo(persistedProduct.getPrixVente()));
                assertEquals("TND", persistedProduct.getDevise());
                entityManager.getTransaction().commit();
                assertSqliteInteger(database, "money-v2-product", 9007199254740993L, 10000L);

                entityManager.getTransaction().begin();
                ProductJpa projectionProduct = product("money-v2-agent-projection", null, null, 1);
                projectionProduct.setTaxCode("TVA_19");
                projectionProduct.setTauxTva(new BigDecimal("0.19"));
                repository.saveAndFlush(projectionProduct);
                entityManager.getTransaction().commit();

                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult projectionWrite = useCase.execute(new MoneyV2ProductPricingCommand(
                        new ProductId("money-v2-agent-projection"),
                        PriceMutation.set(new Money(new BigDecimal("100.000"),
                                new Currency("TND"), PriceBasis.HT)),
                        PriceMutation.set(new Money(new BigDecimal("150.000"),
                                new Currency("TND"), PriceBasis.TTC))));
                entityManager.getTransaction().commit();
                assertEquals(2, projectionWrite.pricingSchemaVersion());

                entityManager.clear();
                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult agentRead = useCase.readForAgent(
                        new ProductId("money-v2-agent-projection"));
                assertEquals("119.000", agentRead.purchaseTtcProjection().agentTtc().amount().toPlainString());
                assertEquals(PriceBasis.TTC, agentRead.purchaseTtcProjection().agentTtc().priceBasis());
                assertEquals("TVA_19", agentRead.purchaseTtcProjection().taxCode());
                assertEquals(new BigDecimal("0.190"), agentRead.purchaseTtcProjection().appliedTaxRate());
                assertEquals("TN_STANDARD", agentRead.purchaseTtcProjection().fiscalProfileId());
                entityManager.getTransaction().commit();

                entityManager.getTransaction().begin();
                ProductJpa noTaxCode = product("money-v2-no-tax-code", null, null, 1);
                noTaxCode.setTauxTva(new BigDecimal("0.19"));
                repository.saveAndFlush(noTaxCode);
                entityManager.getTransaction().commit();
                entityManager.getTransaction().begin();
                useCase.execute(new MoneyV2ProductPricingCommand(new ProductId("money-v2-no-tax-code"),
                        PriceMutation.set(new Money(new BigDecimal("100.000"),
                                new Currency("TND"), PriceBasis.HT)),
                        PriceMutation.keep()));
                entityManager.getTransaction().commit();
                entityManager.clear();
                entityManager.getTransaction().begin();
                assertThrows(TaxResolutionException.class,
                        () -> useCase.readForAgent(new ProductId("money-v2-no-tax-code")));
                entityManager.getTransaction().rollback();

                entityManager.getTransaction().begin();
                assertThrows(IllegalArgumentException.class, () -> useCase.execute(
                        new MoneyV2ProductPricingCommand(new ProductId("money-v2-product"),
                                PriceMutation.set(new Money(BigDecimal.ONE, new Currency("TND"), PriceBasis.TTC)),
                                PriceMutation.keep())));
                entityManager.getTransaction().rollback();
                entityManager.clear();
                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult unchanged = useCase.read(new ProductId("money-v2-product"));
                assertEquals(9007199254740993L, unchanged.pricing().purchasePrice().orElseThrow()
                        .amount().movePointRight(3).longValueExact());
                assertEquals(10000L, unchanged.pricing().baseSalePrice().orElseThrow()
                        .amount().movePointRight(3).longValueExact());
                entityManager.getTransaction().commit();

                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult nonExactProjection = useCase.execute(
                        new MoneyV2ProductPricingCommand(new ProductId("money-v2-product"),
                                PriceMutation.keep(),
                                PriceMutation.set(new Money(new BigDecimal("0.003"), new Currency("TND"),
                                        PriceBasis.TTC))));
                entityManager.getTransaction().commit();
                assertEquals("0.003", nonExactProjection.pricing().baseSalePrice().orElseThrow()
                        .amount().toPlainString());
                assertEquals("0.003", nonExactProjection.saleTaxProjection().saleHt().amount().toPlainString());
                assertEquals("0.004", nonExactProjection.saleTaxProjection().recalculatedTtcAmount().toPlainString());
                assertFalse(nonExactProjection.saleTaxProjection().reproducesReferenceTtc());

                entityManager.getTransaction().begin();
                ProductJpa legacyKept = product("money-v2-keep-legacy", new BigDecimal("7.777"),
                        new BigDecimal("8.888"), 1);
                legacyKept.setTauxTva(new BigDecimal("0.19"));
                repository.saveAndFlush(legacyKept);
                entityManager.getTransaction().commit();

                entityManager.clear();
                entityManager.getTransaction().begin();
                ProductJpa legacyBeforeUpdate = repository.findById("money-v2-keep-legacy").orElseThrow();
                BigDecimal legacyPurchaseBefore = legacyBeforeUpdate.getPrixAchat();
                BigDecimal legacySaleBefore = legacyBeforeUpdate.getPrixVente();
                entityManager.getTransaction().commit();

                entityManager.getTransaction().begin();
                MoneyV2ProductPricingResult updated = useCase.execute(new MoneyV2ProductPricingCommand(
                        new ProductId("money-v2-keep-legacy"), PriceMutation.keep(),
                        PriceMutation.set(new Money(new BigDecimal("42.001"),
                                new Currency("TND"), PriceBasis.TTC))));
                entityManager.getTransaction().commit();

                assertEquals(2, updated.pricingSchemaVersion());
                assertTrue(updated.pricing().purchasePrice().isEmpty());
                assertEquals(PriceBasis.LEGACY_UNKNOWN,
                        updated.historicalLegacy().purchasePrice().orElseThrow().priceBasis());
                assertEquals(0, legacyPurchaseBefore.compareTo(updated.historicalLegacy()
                        .purchasePrice().orElseThrow().amount()));
                assertEquals(0, legacySaleBefore.compareTo(updated.historicalLegacy()
                        .baseSalePrice().orElseThrow().amount()));
                assertEquals("42.001", updated.pricing().baseSalePrice().orElseThrow().amount().toPlainString());

                entityManager.clear();
                entityManager.getTransaction().begin();
                ProductJpa persistedLegacyKept = repository.findById("money-v2-keep-legacy").orElseThrow();
                assertEquals(0, legacyPurchaseBefore.compareTo(persistedLegacyKept.getPrixAchat()));
                assertEquals(0, legacySaleBefore.compareTo(persistedLegacyKept.getPrixVente()));
                assertNull(persistedLegacyKept.getPrixAchatMinor());
                assertEquals(42001L, persistedLegacyKept.getPrixVenteMinor());
                assertEquals("TND", persistedLegacyKept.getPrixVenteCurrency());
                entityManager.getTransaction().commit();
                assertSqliteInteger(database, "money-v2-keep-legacy", null, 42001L);

                try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
                     var statement = connection.createStatement()) {
                    statement.execute("""
                            CREATE TRIGGER fail_money_v2_pricing_update
                            BEFORE UPDATE OF pricing_schema_version ON products
                            WHEN NEW.id = 'money-v2-product'
                            BEGIN
                                SELECT RAISE(ABORT, 'injected Money v2 persistence failure');
                            END
                            """);
                }

                entityManager.clear();
                entityManager.getTransaction().begin();
                assertThrows(RuntimeException.class, () -> useCase.execute(new MoneyV2ProductPricingCommand(
                        new ProductId("money-v2-product"),
                        PriceMutation.set(new Money(new BigDecimal("99.999"),
                                new Currency("TND"), PriceBasis.HT)),
                        PriceMutation.set(new Money(new BigDecimal("88.888"),
                                new Currency("TND"), PriceBasis.TTC)))));
                if (entityManager.getTransaction().isActive()) entityManager.getTransaction().rollback();
                entityManager.clear();

                try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
                     var query = connection.prepareStatement("""
                             SELECT prix_achat_minor, prix_vente_minor, pricing_schema_version
                             FROM products WHERE id = ?
                             """)) {
                    query.setString(1, "money-v2-product");
                    try (ResultSet row = query.executeQuery()) {
                        assertTrue(row.next());
                        assertEquals(9007199254740993L, row.getLong(1));
                        assertEquals(3L, row.getLong(2));
                        assertEquals(2, row.getInt(3));
                    }
                } finally {
                    try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
                         var statement = connection.createStatement()) {
                        statement.execute("DROP TRIGGER IF EXISTS fail_money_v2_pricing_update");
                    }
                }
            } finally {
                if (entityManager.getTransaction().isActive()) entityManager.getTransaction().rollback();
                entityManager.close();
            }
        } finally {
            StandardServiceRegistryBuilder.destroy(registry);
        }
    }

    private ProductJpa product(String id, BigDecimal purchase, BigDecimal sale, int schemaVersion) {
        ProductJpa product = new ProductJpa();
        product.setId(id);
        product.setPrixAchat(purchase);
        product.setPrixVente(sale);
        product.setDevise("TND");
        product.setPricingSchemaVersion(schemaVersion);
        return product;
    }

    private void assertSqliteInteger(Path database, String productId, Long expectedPurchase, Long expectedSale)
            throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath());
             PreparedStatement query = connection.prepareStatement(
                     "SELECT prix_achat_minor, typeof(prix_achat_minor), prix_vente_minor, "
                             + "typeof(prix_vente_minor) FROM products WHERE id = ?")) {
            query.setString(1, productId);
            try (ResultSet row = query.executeQuery()) {
                assertTrue(row.next());
                if (expectedPurchase == null) {
                    assertNull(row.getObject(1));
                    assertEquals("null", row.getString(2));
                } else {
                    assertEquals(expectedPurchase.longValue(), row.getLong(1));
                    assertEquals("integer", row.getString(2));
                }
                assertEquals(expectedSale.longValue(), row.getLong(3));
                assertEquals("integer", row.getString(4));
            }
        }
    }
}
