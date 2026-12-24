package ch.sghaier.mystocky.dto.charts;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.Locale;

public enum ChartTimeRange {
    DAYS_7("7d", 7),
    DAYS_30("30d", 30),
    QUARTER("quarter", 90);

    private final String apiValue;
    private final int days;

    ChartTimeRange(String apiValue, int days) {
        this.apiValue = apiValue;
        this.days = days;
    }

    public String apiValue() {
        return apiValue;
    }

    public int days() {
        return days;
    }

    public boolean isQuarter() {
        return this == QUARTER;
    }

    public LocalDateTime resolveStart(LocalDateTime now) {
        if (now == null) {
            now = LocalDateTime.now();
        }

        if (this == QUARTER) {
            YearMonth month = YearMonth.from(now).minusMonths(2);
            return month.atDay(1).atStartOfDay();
        }

        LocalDate startDate = now.toLocalDate().minusDays(days - 1L);
        return startDate.atStartOfDay();
    }

    public static ChartTimeRange fromQuery(String raw) {
        if (raw == null || raw.isBlank()) {
            return DAYS_30;
        }

        String normalized = raw.trim().toLowerCase(Locale.ROOT);

        if (normalized.equals("7d") || normalized.equals("7j") || normalized.equals("week") || normalized.equals("semaine")) {
            return DAYS_7;
        }

        if (normalized.equals("30d") || normalized.equals("30j") || normalized.equals("month") || normalized.equals("mois")) {
            return DAYS_30;
        }

        if (normalized.equals("quarter")
                || normalized.equals("trimester")
                || normalized.equals("trimestre")
                || normalized.equals("q")
                || normalized.equals("90d")
                || normalized.equals("90j")) {
            return QUARTER;
        }

        return DAYS_30;
    }
}
