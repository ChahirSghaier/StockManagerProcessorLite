package ch.sghaier.mystocky.inventory.application.session;

import ch.sghaier.mystocky.inventory.domain.session.InventoryScope;

public record CreateInventorySessionCommand(
        InventoryScope scope,
        String scopeLocationCode,
        String createdBy,
        String notes) {}
