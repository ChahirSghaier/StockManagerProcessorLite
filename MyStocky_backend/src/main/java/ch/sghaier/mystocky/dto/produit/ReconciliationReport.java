package ch.sghaier.mystocky.dto.produit;

import java.time.LocalDateTime;
import java.util.List;

public record ReconciliationReport(
        LocalDateTime timestamp,
        int totalBalancesChecked,
        int driftsFound,
        int autoHealed,
        List<DriftRecord> drifts
) {}
