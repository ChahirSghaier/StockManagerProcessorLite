package ch.sghaier.mystocky.dto.dashboard;

import java.math.BigDecimal;
import java.util.Map;

public class DemandForecastDTO {
    private Map<String, BigDecimal> productForecast;
    private double mapePercent;
    private double accuracyPercent;
    private int sampleSize;

    public DemandForecastDTO() {}

    public DemandForecastDTO(Map<String, BigDecimal> productForecast, double mapePercent, double accuracyPercent, int sampleSize) {
        this.productForecast = productForecast;
        this.mapePercent = mapePercent;
        this.accuracyPercent = accuracyPercent;
        this.sampleSize = sampleSize;
    }

    public Map<String, BigDecimal> getProductForecast() { return productForecast; }
    public void setProductForecast(Map<String, BigDecimal> productForecast) { this.productForecast = productForecast; }
    public double getMapePercent() { return mapePercent; }
    public void setMapePercent(double mapePercent) { this.mapePercent = mapePercent; }
    public double getAccuracyPercent() { return accuracyPercent; }
    public void setAccuracyPercent(double accuracyPercent) { this.accuracyPercent = accuracyPercent; }
    public int getSampleSize() { return sampleSize; }
    public void setSampleSize(int sampleSize) { this.sampleSize = sampleSize; }
}
