package ch.sghaier.mystocky.inventory.application.session;

import java.util.List;

public record InventorySessionPageView(
        List<InventorySessionView> content,
        int page,
        int pageSize,
        long totalElements,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious) {}
