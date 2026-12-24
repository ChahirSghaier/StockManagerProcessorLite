package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(name = "product_unit_pricing", uniqueConstraints = @UniqueConstraint(
        name = "uk_product_unit_pricing_product_unit_kind",
        columnNames = {"product_id", "unit_code", "price_kind"}))
public class ProductUnitPriceJpa {
    @Id
    @Column(name = "id", nullable = false, length = 36)
    private String id;

    @Column(name = "product_id", nullable = false, length = 36)
    private String productId;

    @Column(name = "unit_code", nullable = false, length = 64)
    private String unitCode;

    @Column(name = "price_kind", nullable = false, length = 16)
    private String priceKind;

    @Column(name = "amount_minor", nullable = false, columnDefinition = "INTEGER")
    private Long amountMinor;

    @Column(name = "currency_code", nullable = false, length = 3)
    private String currencyCode;

    @Column(name = "currency_scale", nullable = false)
    private Integer currencyScale;

    @Column(name = "price_basis", nullable = false, length = 16)
    private String priceBasis;

    @Column(name = "scale_policy_version", nullable = false, length = 64)
    private String scalePolicyVersion;

    public ProductUnitPriceJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getUnitCode() { return unitCode; }
    public void setUnitCode(String unitCode) { this.unitCode = unitCode; }
    public String getPriceKind() { return priceKind; }
    public void setPriceKind(String priceKind) { this.priceKind = priceKind; }
    public Long getAmountMinor() { return amountMinor; }
    public void setAmountMinor(Long amountMinor) { this.amountMinor = amountMinor; }
    public String getCurrencyCode() { return currencyCode; }
    public void setCurrencyCode(String currencyCode) { this.currencyCode = currencyCode; }
    public Integer getCurrencyScale() { return currencyScale; }
    public void setCurrencyScale(Integer currencyScale) { this.currencyScale = currencyScale; }
    public String getPriceBasis() { return priceBasis; }
    public void setPriceBasis(String priceBasis) { this.priceBasis = priceBasis; }
    public String getScalePolicyVersion() { return scalePolicyVersion; }
    public void setScalePolicyVersion(String scalePolicyVersion) { this.scalePolicyVersion = scalePolicyVersion; }
}
