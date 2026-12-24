package ch.sghaier.mystocky.inventory.application;

import ch.sghaier.mystocky.inventory.api.InventoryEventPublisher;
import ch.sghaier.mystocky.inventory.domain.session.events.InventorySessionCompletedEvent;
import ch.sghaier.mystocky.inventory.domain.session.events.InventorySessionLineCountedEvent;
import ch.sghaier.mystocky.inventory.domain.session.events.InventorySessionOpenedEvent;
import ch.sghaier.mystocky.inventory.event.StockAdjustedEvent;
import ch.sghaier.mystocky.inventory.event.StockLowEvent;
import ch.sghaier.mystocky.inventory.event.StockRecoveredEvent;
import ch.sghaier.mystocky.inventory.event.TransferCreatedEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class InventoryEventPublisherImpl implements InventoryEventPublisher {

    private final ApplicationEventPublisher springEventPublisher;

    @Override
    public void publish(StockAdjustedEvent event) {
        springEventPublisher.publishEvent(event);
    }

    @Override
    public void publish(StockLowEvent event) {
        springEventPublisher.publishEvent(event);
    }

    @Override
    public void publish(StockRecoveredEvent event) {
        springEventPublisher.publishEvent(event);
    }

    @Override
    public void publish(TransferCreatedEvent event) {
        springEventPublisher.publishEvent(event);
    }

    @Override
    public void publish(InventorySessionOpenedEvent event) {
        springEventPublisher.publishEvent(event);
    }

    @Override
    public void publish(InventorySessionLineCountedEvent event) {
        springEventPublisher.publishEvent(event);
    }

    @Override
    public void publish(InventorySessionCompletedEvent event) {
        springEventPublisher.publishEvent(event);
    }
}
