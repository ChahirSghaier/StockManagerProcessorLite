package ch.sghaier.mystocky.stock.internal;

import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.stock.api.StockActorPort;
import org.springframework.stereotype.Component;

@Component
public class SecurityStockActorAdapter implements StockActorPort {
    private final CurrentUserProvider currentUser;

    public SecurityStockActorAdapter(CurrentUserProvider currentUser) {
        this.currentUser = currentUser;
    }

    @Override
    public String currentUserId() {
        return currentUser.getCurrentUserId();
    }
}
