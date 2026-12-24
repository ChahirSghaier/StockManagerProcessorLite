package ch.sghaier.mystocky.inventory.api.dto;

public record CreateReservationRequest(
    String productId,
    String unit,
    String locationCode,
    double quantity,
    Long expiresInSeconds,
    String contextType,
    String contextId
) {}
