package ch.sghaier.mystocky.inventory.api.dto;

import ch.sghaier.mystocky.inventory.domain.session.InventoryScope;

public record CreateInventorySessionRequest(
    InventoryScope scope,
    String scopeLocationCode,
    String notes
) {}
