package ch.sghaier.mystocky.events.stock;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class StockChangedEventListener {

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onStockChanged(StockChangedEvent event) {
        // The stock entry slice keeps the event contract explicit while deferring downstream side effects
        // until the transaction has been committed successfully.
    }
}
