package ch.sghaier.mystocky.inventory.api.dto;

import ch.sghaier.mystocky.inventory.domain.session.InventoryScope;
import ch.sghaier.mystocky.inventory.domain.session.InventorySession;
import ch.sghaier.mystocky.inventory.domain.session.InventorySessionStatus;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record InventorySessionResponse(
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
    List<InventorySessionLineResponse> lines
) {
    public static InventorySessionResponse from(InventorySession session) {
        return from(session, null);
    }

    public static InventorySessionResponse from(InventorySession session, String createdByName) {
        return new InventorySessionResponse(
            session.getId().toString(),
            session.getSessionNumber(),
            session.getStatus().name(),
            session.getScope().name(),
            session.getScopeLocationCode(),
            session.getCreatedBy(),
            createdByName,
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
            session.getLines().stream()
                .map(InventorySessionLineResponse::from)
                .toList()
        );
    }
}
