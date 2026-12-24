package ch.sghaier.mystocky.inventory.application.session;

import ch.sghaier.mystocky.inventory.api.InventorySessionDisplayPort;
import ch.sghaier.mystocky.inventory.domain.session.InventorySession;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record InventorySessionView(
        String id,
        String sessionNumber,
        String status,
        String scope,
        String scopeLocationCode,
        String createdBy,
        String createdByName,
        LocalDateTime startedAt,
        LocalDateTime completedAt,
        LocalDateTime approvedAt,
        LocalDateTime cancelledAt,
        String cancelReason,
        BigDecimal totalExpected,
        BigDecimal totalCounted,
        BigDecimal totalDifference,
        String notes,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        List<InventorySessionLineView> lines) {

    static InventorySessionView from(
            InventorySession session,
            InventorySessionDisplayPort.InventorySessionDisplayData displayData) {
        Map<String, InventorySessionDisplayPort.ProductDisplay> products = displayData.products();
        List<InventorySessionLineView> lines = session.getLines().stream().map(line -> {
            InventorySessionDisplayPort.ProductDisplay product = products.get(line.getProductId());
            return new InventorySessionLineView(
                    line.getId().toString(),
                    line.getProductId(),
                    product != null ? product.label() : null,
                    product != null ? product.sku() : null,
                    line.getLocationCode(),
                    line.getUnit(),
                    line.getExpectedQuantity(),
                    line.getCountedQuantity(),
                    line.getDifference(),
                    line.getReason(),
                    line.getCountedAt(),
                    line.getCountedBy(),
                    line.getStatus().name());
        }).toList();

        return new InventorySessionView(
                session.getId().toString(),
                session.getSessionNumber(),
                session.getStatus().name(),
                session.getScope().name(),
                session.getScopeLocationCode(),
                session.getCreatedBy(),
                displayData.userDisplayName(),
                session.getStartedAt(),
                session.getCompletedAt(),
                session.getApprovedAt(),
                session.getCancelledAt(),
                session.getCancelReason(),
                session.getTotalExpected(),
                session.getTotalCounted(),
                session.getTotalDifference(),
                session.getNotes(),
                session.getCreatedAt(),
                session.getUpdatedAt(),
                lines);
    }
}
