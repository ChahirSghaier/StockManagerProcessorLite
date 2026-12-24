package ch.sghaier.mystocky.pricing;

import java.util.Map;

public class PricingContext {

    private String customerId;
    private String companyId;
    private boolean taxEnabled;
    private String currency;
    private Map<String, Object> stockSnapshot;
    private Map<String, Object> serviceSnapshot;
    private Map<String, Object> runtimeFlags;
    private CustomerSnapshot customer;

    public static PricingContext empty() {
        PricingContext ctx = new PricingContext();
        ctx.taxEnabled = true;
        ctx.currency = "TND";
        return ctx;
    }

    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getCompanyId() { return companyId; }
    public void setCompanyId(String companyId) { this.companyId = companyId; }
    public boolean isTaxEnabled() { return taxEnabled; }
    public void setTaxEnabled(boolean taxEnabled) { this.taxEnabled = taxEnabled; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public Map<String, Object> getStockSnapshot() { return stockSnapshot; }
    public void setStockSnapshot(Map<String, Object> stockSnapshot) { this.stockSnapshot = stockSnapshot; }
    public Map<String, Object> getServiceSnapshot() { return serviceSnapshot; }
    public void setServiceSnapshot(Map<String, Object> serviceSnapshot) { this.serviceSnapshot = serviceSnapshot; }
    public Map<String, Object> getRuntimeFlags() { return runtimeFlags; }
    public void setRuntimeFlags(Map<String, Object> runtimeFlags) { this.runtimeFlags = runtimeFlags; }
    public CustomerSnapshot getCustomer() { return customer; }
    public void setCustomer(CustomerSnapshot customer) { this.customer = customer; }
}
