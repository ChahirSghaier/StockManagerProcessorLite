package ch.sghaier.mystocky.services;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.springframework.stereotype.Service;

import ch.sghaier.mystocky.dto.config.ComputedSegment;
import ch.sghaier.mystocky.dto.config.ComputedSegment.Confidence;
import ch.sghaier.mystocky.dto.config.ComputedSegment.Label;

@Service
public class CustomerSegmentService {

    private static final int NEW_THRESHOLD_DAYS = 30;
    private static final int DORMANT_THRESHOLD_DAYS = 60;
    private static final int LOST_THRESHOLD_DAYS = 120;
    private static final double LOYAL_FREQ_THRESHOLD = 2.0;
    private static final double VIP_FREQ_THRESHOLD = 2.0;
    private static final double VIP_BASKET_MULTIPLIER = 2.0;

    public ComputedSegment compute(int totalInvoices, double totalRevenue,
                                    double averageBasket, double avgBasketAllCustomers,
                                    LocalDateTime firstPurchaseDate,
                                    LocalDateTime lastPurchaseDate,
                                    double purchaseFrequencyPerMonth) {
        LocalDateTime now = LocalDateTime.now();
        long daysSinceFirst = firstPurchaseDate != null
            ? ChronoUnit.DAYS.between(firstPurchaseDate, now) : Long.MAX_VALUE;
        long daysSinceLast = lastPurchaseDate != null
            ? ChronoUnit.DAYS.between(lastPurchaseDate, now) : Long.MAX_VALUE;

        Confidence confidence = computeConfidence(totalInvoices, daysSinceFirst);
        Label label = classify(totalInvoices, daysSinceFirst, daysSinceLast,
                                purchaseFrequencyPerMonth, averageBasket, avgBasketAllCustomers);
        String summary = buildSummary(label, purchaseFrequencyPerMonth, averageBasket, totalInvoices);

        return new ComputedSegment(label, confidence, summary, totalInvoices,
                                    purchaseFrequencyPerMonth, averageBasket,
                                    daysSinceFirst, daysSinceLast);
    }

    public ComputedSegment compute(int totalInvoices, double totalRevenue,
                                    double averageBasket,
                                    LocalDateTime firstPurchaseDate,
                                    LocalDateTime lastPurchaseDate,
                                    double purchaseFrequencyPerMonth) {
        return compute(totalInvoices, totalRevenue, averageBasket, 0.0,
                        firstPurchaseDate, lastPurchaseDate, purchaseFrequencyPerMonth);
    }

    private Label classify(int totalInvoices, long daysSinceFirst,
                            long daysSinceLast, double freqPerMonth,
                            double avgBasket, double avgBasketAll) {
        // Order: LOST > DORMANT > NEW > VIP > LOYAL > ACTIVE
        if (totalInvoices == 0) return Label.UNKNOWN;
        if (daysSinceLast > LOST_THRESHOLD_DAYS) return Label.LOST;
        if (daysSinceLast > DORMANT_THRESHOLD_DAYS) return Label.DORMANT;
        if (daysSinceFirst < NEW_THRESHOLD_DAYS || totalInvoices == 1) return Label.NEW;
        if (freqPerMonth >= VIP_FREQ_THRESHOLD
            && avgBasketAll > 0
            && avgBasket >= avgBasketAll * VIP_BASKET_MULTIPLIER) {
            return Label.VIP;
        }
        if (freqPerMonth >= LOYAL_FREQ_THRESHOLD) return Label.LOYAL;
        return Label.ACTIVE;
    }

    private Confidence computeConfidence(int totalInvoices, long daysSinceFirst) {
        if (totalInvoices >= 10 && daysSinceFirst >= 90) return Confidence.HIGH;
        if (totalInvoices >= 3) return Confidence.MEDIUM;
        return Confidence.LOW;
    }

    private String buildSummary(Label label, double freqPerMonth,
                                 double avgBasket, int totalInvoices) {
        return String.format("%s — %.1f achats/mois, %.0f TND/panier, %d facture(s)",
                             label.name(), freqPerMonth, avgBasket, totalInvoices);
    }
}
