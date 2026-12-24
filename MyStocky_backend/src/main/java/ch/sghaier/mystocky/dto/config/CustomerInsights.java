package ch.sghaier.mystocky.dto.config;

import java.time.LocalDateTime;
import java.util.List;

public class CustomerInsights {

    private Long customerId;
    private String customerName;
    private String segment;
    private String loyaltyLevel;

    private int totalInvoices;
    private double totalRevenue;
    private double averageBasket;

    private LocalDateTime firstPurchaseDate;
    private LocalDateTime lastPurchaseDate;

    private double purchaseFrequencyPerMonth;

    private List<TopProduct> topProducts;

    private ComputedSegment computedSegment;
    private String currencyCode;

    public CustomerInsights() {}

    public CustomerInsights(Long customerId, String customerName, String segment, String loyaltyLevel,
                            int totalInvoices, double totalRevenue, double averageBasket,
                            LocalDateTime firstPurchaseDate, LocalDateTime lastPurchaseDate,
                            double purchaseFrequencyPerMonth, List<TopProduct> topProducts) {
        this(customerId, customerName, segment, loyaltyLevel, totalInvoices, totalRevenue,
             averageBasket, firstPurchaseDate, lastPurchaseDate, purchaseFrequencyPerMonth,
             topProducts, null);
    }

    public CustomerInsights(Long customerId, String customerName, String segment, String loyaltyLevel,
                            int totalInvoices, double totalRevenue, double averageBasket,
                            LocalDateTime firstPurchaseDate, LocalDateTime lastPurchaseDate,
                            double purchaseFrequencyPerMonth, List<TopProduct> topProducts,
                            ComputedSegment computedSegment) {
        this.customerId = customerId;
        this.customerName = customerName;
        this.segment = segment;
        this.loyaltyLevel = loyaltyLevel;
        this.totalInvoices = totalInvoices;
        this.totalRevenue = totalRevenue;
        this.averageBasket = averageBasket;
        this.firstPurchaseDate = firstPurchaseDate;
        this.lastPurchaseDate = lastPurchaseDate;
        this.purchaseFrequencyPerMonth = purchaseFrequencyPerMonth;
        this.topProducts = topProducts;
        this.computedSegment = computedSegment;
    }

    public Long getCustomerId() { return customerId; }
    public void setCustomerId(Long customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getSegment() { return segment; }
    public void setSegment(String segment) { this.segment = segment; }
    public String getLoyaltyLevel() { return loyaltyLevel; }
    public void setLoyaltyLevel(String loyaltyLevel) { this.loyaltyLevel = loyaltyLevel; }
    public int getTotalInvoices() { return totalInvoices; }
    public void setTotalInvoices(int totalInvoices) { this.totalInvoices = totalInvoices; }
    public double getTotalRevenue() { return totalRevenue; }
    public void setTotalRevenue(double totalRevenue) { this.totalRevenue = totalRevenue; }
    public double getAverageBasket() { return averageBasket; }
    public void setAverageBasket(double averageBasket) { this.averageBasket = averageBasket; }
    public LocalDateTime getFirstPurchaseDate() { return firstPurchaseDate; }
    public void setFirstPurchaseDate(LocalDateTime firstPurchaseDate) { this.firstPurchaseDate = firstPurchaseDate; }
    public LocalDateTime getLastPurchaseDate() { return lastPurchaseDate; }
    public void setLastPurchaseDate(LocalDateTime lastPurchaseDate) { this.lastPurchaseDate = lastPurchaseDate; }
    public double getPurchaseFrequencyPerMonth() { return purchaseFrequencyPerMonth; }
    public void setPurchaseFrequencyPerMonth(double purchaseFrequencyPerMonth) { this.purchaseFrequencyPerMonth = purchaseFrequencyPerMonth; }
    public List<TopProduct> getTopProducts() { return topProducts; }
    public void setTopProducts(List<TopProduct> topProducts) { this.topProducts = topProducts; }
    public ComputedSegment getComputedSegment() { return computedSegment; }
    public void setComputedSegment(ComputedSegment computedSegment) { this.computedSegment = computedSegment; }
    public String getCurrencyCode() { return currencyCode; }
    public void setCurrencyCode(String currencyCode) { this.currencyCode = currencyCode; }

    public static class TopProduct {
        private String productName;
        private long count;
        private double totalAmount;

        public TopProduct() {}

        public TopProduct(String productName, long count, double totalAmount) {
            this.productName = productName;
            this.count = count;
            this.totalAmount = totalAmount;
        }

        public String getProductName() { return productName; }
        public void setProductName(String productName) { this.productName = productName; }
        public long getCount() { return count; }
        public void setCount(long count) { this.count = count; }
        public double getTotalAmount() { return totalAmount; }
        public void setTotalAmount(double totalAmount) { this.totalAmount = totalAmount; }
    }
}
