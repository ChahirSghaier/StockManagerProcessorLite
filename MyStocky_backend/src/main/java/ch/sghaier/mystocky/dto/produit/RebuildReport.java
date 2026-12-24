package ch.sghaier.mystocky.dto.produit;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record RebuildReport(
        LocalDateTime timestamp,
        int productsChecked,
        int locationsChecked,
        int balancesChecked,
        int movementsReplayed,
        int balancesCreated,
        int balancesUpdated,
        int balancesDeleted,
        int balancesSkipped,
        int nonRepairableAnomalies,
        int preRebuildDrifts,
        int postRebuildDrifts,
        BigDecimal preRebuildScore,
        BigDecimal postRebuildScore,
        boolean success,
        long durationMs,
        List<ConsistencyIssue> unresolvedIssues,
        List<ConsistencyDrift> unresolvedDrifts
) {}
