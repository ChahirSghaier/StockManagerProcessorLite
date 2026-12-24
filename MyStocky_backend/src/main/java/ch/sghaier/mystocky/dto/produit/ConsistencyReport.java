package ch.sghaier.mystocky.dto.produit;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record ConsistencyReport(
        LocalDateTime timestamp,
        int productsChecked,
        int locationsChecked,
        int unitsChecked,
        int balancesChecked,
        int movementsReplayed,
        int missingBalances,
        int orphanBalances,
        int duplicateBalances,
        int negativeBalances,
        int unknownLocations,
        int unknownUnits,
        int unknownProducts,
        int balanceWithoutMovement,
        int movementWithoutBalance,
        int duplicateMovements,
        int legacyLocationCodes,
        int quantityDrifts,
        int balancesToCreate,
        int balancesToUpdate,
        int balancesToDelete,
        boolean consistent,
        BigDecimal integrityScore,
        boolean dryRun,
        String status,
        List<ConsistencyIssue> issues,
        List<ConsistencyDrift> drifts
) {}
