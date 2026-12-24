package ch.sghaier.mystocky.domain.spec;

import java.time.LocalDateTime;

public record ServiceExecutionFilter(
    String search,
    String status,
    String technician,
    String customer,
    String locationCode,
    LocalDateTime dateFrom,
    LocalDateTime dateTo
) {
    public static ServiceExecutionFilter empty() {
        return new ServiceExecutionFilter(null, null, null, null, null, null, null);
    }

    public boolean hasFilters() {
        return search != null || status != null || technician != null
            || customer != null || locationCode != null
            || dateFrom != null || dateTo != null;
    }
}
