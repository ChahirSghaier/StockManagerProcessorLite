package ch.sghaier.mystocky.inventory.api;

import ch.sghaier.mystocky.inventory.event.StockAdjustedEvent;
import ch.sghaier.mystocky.inventory.event.StockLowEvent;
import ch.sghaier.mystocky.inventory.event.StockRecoveredEvent;
import ch.sghaier.mystocky.inventory.event.TransferCreatedEvent;

public interface InventoryEventPublisher {
    void publish(StockAdjustedEvent event);
    void publish(StockLowEvent event);
    void publish(StockRecoveredEvent event);
    void publish(TransferCreatedEvent event);
    void publish(ch.sghaier.mystocky.inventory.domain.session.events.InventorySessionOpenedEvent event);
    void publish(ch.sghaier.mystocky.inventory.domain.session.events.InventorySessionLineCountedEvent event);
    void publish(ch.sghaier.mystocky.inventory.domain.session.events.InventorySessionCompletedEvent event);
}
