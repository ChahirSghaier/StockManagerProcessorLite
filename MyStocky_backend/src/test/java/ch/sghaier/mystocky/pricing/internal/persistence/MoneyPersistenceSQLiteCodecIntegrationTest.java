package ch.sghaier.mystocky.pricing.internal.persistence;

import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.sql.Types;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class MoneyPersistenceSQLiteCodecIntegrationTest {
    private final CurrencyScalePolicy policy = CurrencyScalePolicy.v1();
    private final MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(policy);
    private final MoneyPersistenceCodec codec = new MoneyPersistenceCodec(policy);

    @Test
    void sqliteIntegerRoundTripPreservesExactMoneyAndNullZeroDistinction() throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite::memory:")) {
            createFixture(connection);
            Map<Integer, Money> expected = new LinkedHashMap<>();
            expected.put(1, canonicalize("10.001"));
            expected.put(2, canonicalize("0"));
            expected.put(3, canonicalize(BigDecimal.valueOf(Long.MAX_VALUE, 3)));
            expected.put(4, canonicalize(BigDecimal.valueOf(Long.MIN_VALUE, 3)));

            for (Map.Entry<Integer, Money> entry : expected.entrySet()) {
                insert(connection, entry.getKey(), codec.encode(entry.getValue()));
            }
            insert(connection, 5, codec.encodeNullable(null));

            try (Statement statement = connection.createStatement();
                 ResultSet rows = statement.executeQuery("select id, amount_minor, currency_code, currency_scale, "
                         + "price_basis, scale_policy_version, typeof(amount_minor) as storage_type "
                         + "from money_codec_fixture order by id")) {
                int rowCount = 0;
                while (rows.next()) {
                    rowCount++;
                    int id = rows.getInt("id");
                    boolean expectedAbsent = id == 5;
                    assertEquals(expectedAbsent, rows.getObject("amount_minor") == null);
                    if (expectedAbsent) {
                        assertEquals("null", rows.getString("storage_type"));
                        assertNull(codec.decodeNullable(readValue(rows)));
                        continue;
                    }

                    assertEquals("integer", rows.getString("storage_type"));
                    MoneyPersistenceValue persisted = readValue(rows);
                    assertEquals(expected.get(id), codec.decode(persisted));
                    if (id == 2) assertEquals(0L, persisted.amountMinor());
                }
                assertEquals(5, rowCount);
            }
        }
    }

    @Test
    void outOfRangeMoneyIsRejectedBeforeAnySqliteWrite() throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite::memory:")) {
            createFixture(connection);
            Money tooLarge = canonicalize("999999999999999999.999");

            assertThrows(MoneyPersistenceException.class, () -> codec.encode(tooLarge));
            try (Statement statement = connection.createStatement();
                 ResultSet rows = statement.executeQuery("select count(*) from money_codec_fixture")) {
                assertTrue(rows.next());
                assertEquals(0, rows.getInt(1));
            }
        }
    }

    private void createFixture(Connection connection) throws Exception {
        try (Statement statement = connection.createStatement()) {
            statement.execute("create table money_codec_fixture ("
                    + "id integer primary key, amount_minor INTEGER, currency_code TEXT, currency_scale INTEGER, "
                    + "price_basis TEXT, scale_policy_version TEXT)");
        }
    }

    private void insert(Connection connection, int id, MoneyPersistenceValue value) throws Exception {
        String sql = "insert into money_codec_fixture "
                + "(id, amount_minor, currency_code, currency_scale, price_basis, scale_policy_version) "
                + "values (?, ?, ?, ?, ?, ?)";
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, id);
            if (value.isAbsent()) {
                statement.setNull(2, Types.BIGINT);
                statement.setNull(3, Types.VARCHAR);
                statement.setNull(4, Types.INTEGER);
                statement.setNull(5, Types.VARCHAR);
                statement.setNull(6, Types.VARCHAR);
            } else {
                statement.setLong(2, value.amountMinor());
                statement.setString(3, value.currencyCode());
                statement.setInt(4, value.currencyScale());
                statement.setString(5, value.priceBasis());
                statement.setString(6, value.scalePolicyVersion());
            }
            assertEquals(1, statement.executeUpdate());
        }
    }

    private MoneyPersistenceValue readValue(ResultSet row) throws Exception {
        long rawMinor = row.getLong("amount_minor");
        Long amountMinor = row.wasNull() ? null : rawMinor;
        if (amountMinor == null) return MoneyPersistenceValue.absent();
        return new MoneyPersistenceValue(amountMinor, row.getString("currency_code"),
                row.getInt("currency_scale"), row.getString("price_basis"),
                row.getString("scale_policy_version"));
    }

    private Money canonicalize(String amount) {
        return canonicalize(new BigDecimal(amount));
    }

    private Money canonicalize(BigDecimal amount) {
        return canonicalizer.canonicalizeExact(new Money(amount, new Currency("TND"), PriceBasis.TTC));
    }
}
