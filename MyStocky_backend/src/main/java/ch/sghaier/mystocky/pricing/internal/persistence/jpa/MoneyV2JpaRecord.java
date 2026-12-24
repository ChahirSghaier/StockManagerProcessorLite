package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "money_v2_p2_2_probe")
public class MoneyV2JpaRecord {
    @Id
    @Column(name = "record_id", nullable = false, length = 80)
    private String id;

    @Column(name = "description", nullable = false, length = 120)
    private String description;

    @Column(name = "amount_minor", columnDefinition = "INTEGER")
    private Long amountMinor;

    @Column(name = "currency_code", length = 3)
    private String currencyCode;

    @Column(name = "currency_scale")
    private Integer currencyScale;

    @Column(name = "price_basis", length = 24)
    private String priceBasis;

    @Column(name = "scale_policy_version", length = 80)
    private String scalePolicyVersion;

    protected MoneyV2JpaRecord() {
    }

    MoneyV2JpaRecord(String id, String description, MoneyPersistenceColumns money) {
        this.id = id;
        this.description = description;
        apply(money);
    }

    void update(String description, MoneyPersistenceColumns money) {
        this.description = description;
        apply(money);
    }

    String id() {
        return id;
    }

    String description() {
        return description;
    }

    MoneyPersistenceColumns money() {
        return new MoneyPersistenceColumns(amountMinor, currencyCode, currencyScale, priceBasis, scalePolicyVersion);
    }

    private void apply(MoneyPersistenceColumns money) {
        this.amountMinor = money.amountMinor();
        this.currencyCode = money.currencyCode();
        this.currencyScale = money.currencyScale();
        this.priceBasis = money.priceBasis();
        this.scalePolicyVersion = money.scalePolicyVersion();
    }
}
