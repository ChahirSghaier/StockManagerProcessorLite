package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceCodec;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceValue;
import jakarta.persistence.EntityManager;

import java.util.Objects;
import java.util.Optional;

/** Isolated JPA adapter for the P2.2 persistence proof; it is not production-wired. */
public final class JpaMoneyPersistenceAdapter {
    private final EntityManager entityManager;
    private final MoneyPersistenceCodec codec;

    public JpaMoneyPersistenceAdapter(EntityManager entityManager, MoneyPersistenceCodec codec) {
        this.entityManager = Objects.requireNonNull(entityManager, "entityManager is required");
        this.codec = Objects.requireNonNull(codec, "codec is required");
    }

    public void save(String id, String description, Money money) {
        Objects.requireNonNull(id, "id is required");
        Objects.requireNonNull(description, "description is required");

        MoneyPersistenceColumns encoded = MoneyPersistenceColumns.from(codec.encodeNullable(money));
        MoneyV2JpaRecord record = entityManager.find(MoneyV2JpaRecord.class, id);
        if (record == null) {
            entityManager.persist(new MoneyV2JpaRecord(id, description, encoded));
        } else {
            record.update(description, encoded);
        }
    }

    public Optional<Snapshot> find(String id) {
        MoneyV2JpaRecord record = entityManager.find(MoneyV2JpaRecord.class, id);
        if (record == null) return Optional.empty();

        MoneyPersistenceValue persisted = record.money().toValue();
        return Optional.of(new Snapshot(record.description(), codec.decodeNullable(persisted)));
    }

    public record Snapshot(String description, Money money) {
    }
}
