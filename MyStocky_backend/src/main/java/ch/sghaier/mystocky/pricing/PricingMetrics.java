package ch.sghaier.mystocky.pricing;

import java.math.BigDecimal;
import java.util.List;

public class PricingMetrics {

    private long auditedLines;
    private long divergentLines;
    private BigDecimal divergenceRate;
    private BigDecimal revenueAtRisk;
    private BigDecimal totalPositiveDrift;
    private BigDecimal totalNegativeDrift;
    private List<DivergentItem> topDivergentProducts;
    private List<DivergentItem> topDivergentServices;

    public PricingMetrics() {}

    public long getAuditedLines() { return auditedLines; }
    public void setAuditedLines(long auditedLines) { this.auditedLines = auditedLines; }
    public long getDivergentLines() { return divergentLines; }
    public void setDivergentLines(long divergentLines) { this.divergentLines = divergentLines; }
    public BigDecimal getDivergenceRate() { return divergenceRate; }
    public void setDivergenceRate(BigDecimal divergenceRate) { this.divergenceRate = divergenceRate; }
    public BigDecimal getRevenueAtRisk() { return revenueAtRisk; }
    public void setRevenueAtRisk(BigDecimal revenueAtRisk) { this.revenueAtRisk = revenueAtRisk; }
    public BigDecimal getTotalPositiveDrift() { return totalPositiveDrift; }
    public void setTotalPositiveDrift(BigDecimal totalPositiveDrift) { this.totalPositiveDrift = totalPositiveDrift; }
    public BigDecimal getTotalNegativeDrift() { return totalNegativeDrift; }
    public void setTotalNegativeDrift(BigDecimal totalNegativeDrift) { this.totalNegativeDrift = totalNegativeDrift; }
    public List<DivergentItem> getTopDivergentProducts() { return topDivergentProducts; }
    public void setTopDivergentProducts(List<DivergentItem> topDivergentProducts) { this.topDivergentProducts = topDivergentProducts; }
    public List<DivergentItem> getTopDivergentServices() { return topDivergentServices; }
    public void setTopDivergentServices(List<DivergentItem> topDivergentServices) { this.topDivergentServices = topDivergentServices; }

    public record DivergentItem(String id, String label, long count, BigDecimal totalDrift) {}
}
