package ch.sghaier.mystocky.dto.config;

public class ComputedSegment {

    public enum Label {
        NEW, ACTIVE, LOYAL, VIP, DORMANT, LOST, UNKNOWN
    }

    public enum Confidence {
        HIGH, MEDIUM, LOW
    }

    private Label label;
    private Confidence confidence;
    private String summary;       // e.g. "VIP — 4.2 achats/mois, 85 TND/panier"
    private int totalInvoices;
    private double purchaseFrequencyPerMonth;
    private double averageBasket;
    private long daysSinceFirstPurchase;
    private long daysSinceLastPurchase;

    public ComputedSegment() {}

    public ComputedSegment(Label label, Confidence confidence, String summary,
                           int totalInvoices, double purchaseFrequencyPerMonth,
                           double averageBasket, long daysSinceFirstPurchase,
                           long daysSinceLastPurchase) {
        this.label = label;
        this.confidence = confidence;
        this.summary = summary;
        this.totalInvoices = totalInvoices;
        this.purchaseFrequencyPerMonth = purchaseFrequencyPerMonth;
        this.averageBasket = averageBasket;
        this.daysSinceFirstPurchase = daysSinceFirstPurchase;
        this.daysSinceLastPurchase = daysSinceLastPurchase;
    }

    public Label getLabel() { return label; }
    public void setLabel(Label label) { this.label = label; }
    public Confidence getConfidence() { return confidence; }
    public void setConfidence(Confidence confidence) { this.confidence = confidence; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public int getTotalInvoices() { return totalInvoices; }
    public void setTotalInvoices(int totalInvoices) { this.totalInvoices = totalInvoices; }
    public double getPurchaseFrequencyPerMonth() { return purchaseFrequencyPerMonth; }
    public void setPurchaseFrequencyPerMonth(double purchaseFrequencyPerMonth) { this.purchaseFrequencyPerMonth = purchaseFrequencyPerMonth; }
    public double getAverageBasket() { return averageBasket; }
    public void setAverageBasket(double averageBasket) { this.averageBasket = averageBasket; }
    public long getDaysSinceFirstPurchase() { return daysSinceFirstPurchase; }
    public void setDaysSinceFirstPurchase(long daysSinceFirstPurchase) { this.daysSinceFirstPurchase = daysSinceFirstPurchase; }
    public long getDaysSinceLastPurchase() { return daysSinceLastPurchase; }
    public void setDaysSinceLastPurchase(long daysSinceLastPurchase) { this.daysSinceLastPurchase = daysSinceLastPurchase; }
}
