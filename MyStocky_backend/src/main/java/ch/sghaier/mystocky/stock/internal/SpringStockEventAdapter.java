package ch.sghaier.mystocky.stock.internal;

import ch.sghaier.mystocky.events.stock.StockChangedEvent;
import ch.sghaier.mystocky.stock.api.StockEventPort;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

@Component
public class SpringStockEventAdapter implements StockEventPort {
    private final ApplicationEventPublisher publisher;

    public SpringStockEventAdapter(ApplicationEventPublisher publisher) {
        this.publisher = publisher;
    }

    @Override
    public void stockChanged(String productId, String locationCode, double quantity, String operation) {
        publisher.publishEvent(new StockChangedEvent(productId, locationCode, quantity, operation));
    }
}
