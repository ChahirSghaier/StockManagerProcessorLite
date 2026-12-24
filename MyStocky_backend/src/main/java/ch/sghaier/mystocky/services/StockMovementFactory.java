package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.services.produit.IStockService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

import static ch.sghaier.mystocky.services.produit.StockLocationSupport.*;

public final class StockMovementFactory {

    private StockMovementFactory() {}


    public static StockMovementCommand from(
            ProductJpa jpa,
            AdjustStockRequest request,
            StockInfo before,
            StockInfo after,
            String userId,
            String originId
    ) {
        return from(
                jpa.getId(), jpa.getSku(),
                request, before, after, userId, originId
        );
    }

    public static StockMovementCommand from(
            String produitId, String sku,
            AdjustStockRequest request,
            StockInfo before,
            StockInfo after,
            String userId,
            String originId
    ) {
        boolean transfer = isTransfer(request);
        BigDecimal delta = request.getQuantiteDelta() != null
                ? request.getQuantiteDelta()
                : BigDecimal.ZERO;

        MovementType type;
        BigDecimal quantity;

        if (transfer) {
            type = MovementType.TRANSFER;
            quantity = resolveTransferQuantity(request, before, after);
        } else if (isInitialization(request)) {
            type = MovementType.INITIALIZATION;
            quantity = delta.abs();
        } else if (delta.compareTo(BigDecimal.ZERO) > 0) {
            type = MovementType.IN;
            quantity = delta.abs();
        } else if (delta.compareTo(BigDecimal.ZERO) < 0) {
            type = MovementType.OUT;
            quantity = delta.abs();
        } else {
            type = MovementType.TRANSFER;
            quantity = BigDecimal.ZERO;
        }

        String source = transfer
                ? normalizeLocationCode(firstNonBlank(request.getLocalisation(), before != null ? before.getLocalisation() : null))
                : normalizeLocationCode(firstNonBlank(before != null ? before.getLocalisation() : null, request.getLocalisation()));

String destination = transfer
                ? normalizeLocationCode(firstNonBlank(request.getDestination(), after != null ? after.getLocalisation() : null))
                : normalizeLocationCode(firstNonBlank(
                        request.getLocalisation(),
                        before != null ? before.getLocalisation() : null,
                        after != null ? after.getLocalisation() : null));

        return StockMovementCommand.builder()
                .produitId(produitId)
                .sku(sku)
                .unite(request.getUnite())
                .quantite(quantity)
                .type(type)
                .localisationSource(source)
                .localisationDestination(destination)
                .origin(resolveManualOrigin(request))
                .originId(originId)
                .notes(request.getNotes())
                .userId(userId)
                .timestamp(LocalDateTime.now())
                .build();
    }

    public static StockMovementCommand fromDelta(
            ProductJpa produit,
            IStockService.StockDeltaLine line,
            String oldPrimaryLocation,
            String newPrimaryLocation,
            String effectiveLocation,
            String userId
    ) {
        String unite = line.unite();
        BigDecimal delta = line.quantiteDelta();
        MovementType type = delta.compareTo(BigDecimal.ZERO) > 0 ? MovementType.IN : MovementType.OUT;
        BigDecimal quantity = delta.abs();
        String referenceNumber = trimToNull(line.referenceNumber());
        String defaultNote = referenceNumber != null
                ? "AUTO_SYNC_FACTURE_STOCK | Facture: " + referenceNumber
                : "AUTO_SYNC_FACTURE_STOCK";

        return StockMovementCommand.builder()
                .produitId(produit.getId())
                .sku(produit.getSku())
                .unite(unite)
                .uniteSaisie(trimToNull(line.uniteSaisie()))
                .quantiteSaisie(line.quantiteSaisie() != null ? line.quantiteSaisie().abs() : null)
                .quantiteConvertie(quantity)
                .localisationSource(type == MovementType.OUT
                        ? firstNonBlankLocation(effectiveLocation, oldPrimaryLocation, newPrimaryLocation)
                        : normalizeLocationCode(oldPrimaryLocation))
                .localisationDestination(type == MovementType.IN
                        ? firstNonBlankLocation(effectiveLocation, newPrimaryLocation, oldPrimaryLocation)
                        : normalizeLocationCode(newPrimaryLocation))
                .quantite(quantity)
                .type(type)
                .origin(trimToNull(line.origin()))
                .referenceId(trimToNull(line.referenceId()))
                .referenceNumber(referenceNumber)
                .factureType(trimToNull(line.factureType()))
                .factureNature(trimToNull(line.factureNature()))
                .tvaApplicable(line.tvaApplicable())
                .tauxTva(line.tauxTva())
                .notes(defaultNote)
                .timestamp(LocalDateTime.now())
                .userId(userId)
                .build();
    }

    private static boolean isTransfer(AdjustStockRequest request) {
        String op = request.getOperationType();
        if (op != null && "TRANSFER".equalsIgnoreCase(op.trim())) {
            return true;
        }
        if (request.getDestination() != null && !request.getDestination().isBlank()) {
            return true;
        }
        return request.getQuantiteTransfert() != null
                && request.getQuantiteTransfert().compareTo(BigDecimal.ZERO) > 0;
    }

    private static boolean isInitialization(AdjustStockRequest request) {
        String op = trimToNull(request != null ? request.getOperationType() : null);
        if (op == null) {
            return false;
        }
        String normalized = op.trim().toUpperCase();
        return "INITIALIZATION".equals(normalized)
                || "INITIALISATION".equals(normalized)
                || "INIT".equals(normalized);
    }

    private static BigDecimal resolveTransferQuantity(AdjustStockRequest request, StockInfo before, StockInfo after) {
        if (request.getQuantiteTransfert() != null && request.getQuantiteTransfert().compareTo(BigDecimal.ZERO) > 0) {
            return request.getQuantiteTransfert();
        }

        if (request.getQuantiteDelta() != null && request.getQuantiteDelta().compareTo(BigDecimal.ZERO) != 0) {
            return request.getQuantiteDelta().abs();
        }

        String destination = trimToNull(request.getDestination());
        BigDecimal destinationDelta = computeLocationDelta(before, after, destination);
        if (destinationDelta.compareTo(BigDecimal.ZERO) > 0) {
            return destinationDelta;
        }

        String source = trimToNull(request.getLocalisation());
        BigDecimal sourceDelta = computeLocationDelta(after, before, source);
        if (sourceDelta.compareTo(BigDecimal.ZERO) > 0) {
            return sourceDelta;
        }

        return computeMaxPositiveLocationDelta(before, after);
    }

    private static BigDecimal computeLocationDelta(StockInfo left, StockInfo right, String location) {
        if (location == null) {
            return BigDecimal.ZERO;
        }

        BigDecimal leftValue = resolveLocationQty(left, location);
        BigDecimal rightValue = resolveLocationQty(right, location);
        return leftValue.subtract(rightValue).max(BigDecimal.ZERO);
    }

    private static BigDecimal computeMaxPositiveLocationDelta(StockInfo before, StockInfo after) {
        Map<String, BigDecimal> beforeMap = before != null ? before.getQuantitesParLocalisation() : null;
        Map<String, BigDecimal> afterMap = after != null ? after.getQuantitesParLocalisation() : null;

        Set<String> locations = new LinkedHashSet<>();
        if (beforeMap != null) {
            locations.addAll(beforeMap.keySet());
        }
        if (afterMap != null) {
            locations.addAll(afterMap.keySet());
        }

        BigDecimal maxDelta = BigDecimal.ZERO;
        for (String location : locations) {
            BigDecimal delta = resolveLocationQty(after, location).subtract(resolveLocationQty(before, location));
            if (delta.compareTo(maxDelta) > 0) {
                maxDelta = delta;
            }
        }

        return maxDelta.max(BigDecimal.ZERO);
    }

    private static BigDecimal resolveLocationQty(StockInfo info, String location) {
        if (info == null || location == null) {
            return BigDecimal.ZERO;
        }

        Map<String, BigDecimal> byLocation = info.getQuantitesParLocalisation();
        if (byLocation == null || byLocation.isEmpty()) {
            return BigDecimal.ZERO;
        }

        BigDecimal qty = byLocation.get(location);
        return qty != null ? qty : BigDecimal.ZERO;
    }

    private static String resolveManualOrigin(AdjustStockRequest request) {
        String operationType = trimToNull(request != null ? request.getOperationType() : null);
        if (operationType == null) {
            return "MANUAL_STOCK";
        }
        return "MANUAL_" + operationType.trim().toUpperCase();
    }
}



