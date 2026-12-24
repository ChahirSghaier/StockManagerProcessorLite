package ch.sghaier.mystocky.inventory.application.reservation;

public record CreateReservationCommand(
        String productId,
        String unit,
        String locationCode,
        double quantity,
        Long expiresInSeconds,
        String contextType,
        String contextId) {}
