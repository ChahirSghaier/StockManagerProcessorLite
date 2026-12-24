package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import ch.sghaier.mystocky.config.SQLiteDialect;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceCodec;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceException;
import org.hibernate.SessionFactory;
import org.hibernate.boot.MetadataSources;
import org.hibernate.boot.registry.StandardServiceRegistry;
import org.hibernate.boot.registry.StandardServiceRegistryBuilder;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityTransaction;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MoneyJpaPersistenceSQLiteIntegrationTest {
    private final CurrencyScalePolicy policy = CurrencyScalePolicy.v1();
    private final MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(policy);
    private final MoneyPersistenceCodec codec = new MoneyPersistenceCodec(policy);

    @Test
    void hibernateJpaRoundTripsMoneyExactlyAndRejectsOverflowBeforeEntityMutation(@TempDir Path tempDirectory)
            throws Exception {
        assertEquals(Long.class, MoneyV2JpaRecord.class.getDeclaredField("amountMinor").getType());
        Path database = tempDirectory.resolve("money-v2-jpa-proof.sqlite");
        StandardServiceRegistry registry = new StandardServiceRegistryBuilder()
                .applySetting("jakarta.persistence.jdbc.driver", "org.sqlite.JDBC")
                .applySetting("jakarta.persistence.jdbc.url", "jdbc:sqlite:" + database.toAbsolutePath())
                .applySetting("hibernate.connection.driver_class", "org.sqlite.JDBC")
                .applySetting("hibernate.connection.url", "jdbc:sqlite:" + database.toAbsolutePath())
                .applySetting("hibernate.dialect", SQLiteDialect.class.getName())
                .applySetting("hibernate.hbm2ddl.auto", "create-drop")
                .applySetting("hibernate.show_sql", "false")
                .applySetting("hibernate.format_sql", "false")
                .build();

        try (SessionFactory sessionFactory = new MetadataSources(registry)
                .addAnnotatedClass(MoneyV2JpaRecord.class)
                .buildMetadata()
                .buildSessionFactory()) {
            assertEquals(1, sessionFactory.getMetamodel().getEntities().size(),
                    "The isolated persistence unit must contain only its probe entity");
            runRoundTripAndOverflowAssertions(sessionFactory, database);
        } finally {
            StandardServiceRegistryBuilder.destroy(registry);
        }
    }

    private void runRoundTripAndOverflowAssertions(SessionFactory sessionFactory, Path database) throws Exception {
        EntityManager entityManager = sessionFactory.createEntityManager();
        try {
            JpaMoneyPersistenceAdapter adapter = new JpaMoneyPersistenceAdapter(entityManager, codec);
            Map<String, Money> expected = expectedValues();

            EntityTransaction transaction = entityManager.getTransaction();
            transaction.begin();
            for (Map.Entry<String, Money> entry : expected.entrySet()) {
                adapter.save(entry.getKey(), "original-" + entry.getKey(), entry.getValue());
            }
            adapter.save("tnd-null", "original-null", null);
            transaction.commit();

            entityManager.clear();
            for (Map.Entry<String, Money> entry : expected.entrySet()) {
                JpaMoneyPersistenceAdapter.Snapshot snapshot = adapter.find(entry.getKey()).orElseThrow();
                assertEquals(entry.getValue(), snapshot.money(), entry.getKey());
            }
            JpaMoneyPersistenceAdapter.Snapshot absent = adapter.find("tnd-null").orElseThrow();
            assertNull(absent.money());

            assertSqliteRepresentation(database, expected);
            assertOverflowDoesNotMutateRecord(entityManager, adapter, expected.get("tnd-10.001"));
        } finally {
            if (entityManager.getTransaction().isActive()) entityManager.getTransaction().rollback();
            entityManager.close();
        }
    }

    private Map<String, Money> expectedValues() {
        Map<String, Money> expected = new LinkedHashMap<>();
        expected.put("tnd-zero", canonicalize("0", "TND", PriceBasis.TTC));
        expected.put("tnd-0.001", canonicalize("0.001", "TND", PriceBasis.HT));
        expected.put("tnd-1.001", canonicalize("1.001", "TND", PriceBasis.TTC));
        expected.put("tnd-10.001", canonicalize("10.001", "TND", PriceBasis.HT));
        expected.put("tnd-10.000", canonicalize("10.000", "TND", PriceBasis.TTC));
        expected.put("tnd-long-max", canonicalize(BigDecimal.valueOf(Long.MAX_VALUE, 3), "TND", PriceBasis.TTC));
        expected.put("tnd-long-min", canonicalize(BigDecimal.valueOf(Long.MIN_VALUE, 3), "TND", PriceBasis.HT));
        expected.put("eur-scale-2", canonicalize("1.00", "EUR", PriceBasis.HT));
        return expected;
    }

    private void assertSqliteRepresentation(Path database, Map<String, Money> expected) throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database.toAbsolutePath())) {
            try (Statement statement = connection.createStatement();
                 ResultSet columns = statement.executeQuery("pragma table_info('money_v2_p2_2_probe')")) {
                boolean amountMinorFound = false;
                while (columns.next()) {
                    if ("amount_minor".equals(columns.getString("name"))) {
                        amountMinorFound = true;
                        assertEquals("INTEGER", columns.getString("type").toUpperCase());
                        assertEquals(0, columns.getInt("notnull"), "amount_minor must be nullable");
                    }
                }
                assertTrue(amountMinorFound);
            }

            try (Statement statement = connection.createStatement();
                 ResultSet tables = statement.executeQuery("select name from sqlite_master "
                         + "where type = 'table' and name not like 'sqlite_%'")) {
                assertTrue(tables.next());
                assertEquals("money_v2_p2_2_probe", tables.getString(1));
                assertFalse(tables.next(), "The temporary persistence unit must not create other tables");
            }

            try (PreparedStatement query = connection.prepareStatement("select record_id, amount_minor, "
                    + "currency_code, currency_scale, price_basis, scale_policy_version, "
                    + "typeof(amount_minor) from money_v2_p2_2_probe order by record_id");
                 ResultSet rows = query.executeQuery()) {
                int count = 0;
                while (rows.next()) {
                    count++;
                    String id = rows.getString(1);
                    if ("tnd-null".equals(id)) {
                        assertNull(rows.getObject(2));
                        assertNull(rows.getString(3));
                        assertNull(rows.getObject(4));
                        assertNull(rows.getString(5));
                        assertNull(rows.getString(6));
                        assertEquals("null", rows.getString(7));
                        continue;
                    }

                    Money money = expected.get(id);
                    assertNotNull(money, "Unexpected persisted row " + id);
                    assertEquals("integer", rows.getString(7), id);
                    assertEquals(codec.encode(money).amountMinor(), rows.getLong(2), id);
                    assertEquals(money.currency().code(), rows.getString(3), id);
                    assertEquals(money.amount().scale(), rows.getInt(4), id);
                    assertEquals(money.priceBasis().name(), rows.getString(5), id);
                    assertEquals(CurrencyScalePolicy.V1, rows.getString(6), id);
                }
                assertEquals(expected.size() + 1, count);
            }
        }
    }

    private void assertOverflowDoesNotMutateRecord(EntityManager entityManager,
                                                    JpaMoneyPersistenceAdapter adapter,
                                                    Money originalMoney) {
        Money overflow = canonicalize("999999999999999999.999", "TND", PriceBasis.HT);
        EntityTransaction transaction = entityManager.getTransaction();
        transaction.begin();
        assertThrows(MoneyPersistenceException.class,
                () -> adapter.save("tnd-10.001", "must-not-persist", overflow));
        transaction.commit();

        entityManager.clear();
        JpaMoneyPersistenceAdapter.Snapshot unchanged = adapter.find("tnd-10.001").orElseThrow();
        assertEquals("original-tnd-10.001", unchanged.description());
        assertEquals(originalMoney, unchanged.money());
    }

    private Money canonicalize(String amount, String currencyCode, PriceBasis basis) {
        return canonicalize(new BigDecimal(amount), currencyCode, basis);
    }

    private Money canonicalize(BigDecimal amount, String currencyCode, PriceBasis basis) {
        Money money = new Money(amount, new Currency(currencyCode), basis);
        return canonicalizer.canonicalizeExact(money);
    }
}
