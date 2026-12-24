package ch.sghaier.mystocky.transfer.internal.immediate;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.services.StockBalanceService;
import ch.sghaier.mystocky.transfer.api.immediate.StockAvailabilityPort;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class JpaStockAvailabilityAdapter implements StockAvailabilityPort {
    private final StockBalanceService stockBalanceService;

    @Override
    public double currentQuantity(String productId, String locationCode) {
        StockBalanceJpa balance = stockBalanceService.findByKey(productId, locationCode, null);
        return balance != null && balance.getCurrentQuantity() != null ? balance.getCurrentQuantity() : 0.0;
    }
}
