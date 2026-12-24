package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;

public class CustomerSnapshot {

    private String customerId;
    private String segment;
    private String loyaltyLevel;
    private BigDecimal totalPurchases;

    public CustomerSnapshot() {}

    public CustomerSnapshot(String customerId, String segment, String loyaltyLevel) {
        this.customerId = customerId;
        this.segment = segment;
        this.loyaltyLevel = loyaltyLevel;
    }

    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getSegment() { return segment; }
    public void setSegment(String segment) { this.segment = segment; }
    public String getLoyaltyLevel() { return loyaltyLevel; }
    public void setLoyaltyLevel(String loyaltyLevel) { this.loyaltyLevel = loyaltyLevel; }
    public BigDecimal getTotalPurchases() { return totalPurchases; }
    public void setTotalPurchases(BigDecimal totalPurchases) { this.totalPurchases = totalPurchases; }

    public boolean hasSegmentOverride() {
        return segment != null && !segment.isBlank();
    }
}
