package ch.sghaier.mystocky.inventory.internal.session;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.inventory.domain.session.InventoryScope;
import ch.sghaier.mystocky.inventory.domain.session.port.InventorySnapshotProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.util.List;

@Component
@RequiredArgsConstructor
public class InventorySnapshotServiceImpl implements InventorySnapshotProvider {

    private final JpaStockBalanceRepository stockBalanceRepository;

    @Override
    @Transactional(readOnly = true)
    public List<SnapshotLine> snapshot(InventoryScope scope, String locationCode) {
        if (scope == InventoryScope.LOCATION && locationCode != null) {
            return stockBalanceRepository.findByLocationCode(locationCode).stream()
                .map(this::toSnapshotLine)
                .toList();
        }
        return stockBalanceRepository.findAll().stream()
            .map(this::toSnapshotLine)
            .toList();
    }

    private SnapshotLine toSnapshotLine(StockBalanceJpa b) {
        return new SnapshotLine(
            b.getProduct() != null ? b.getProduct().getId() : null,
            b.getLocation() != null ? b.getLocation().getCode() : null,
            b.getBaseUnit(),
            b.getCurrentQuantity() != null
                ? BigDecimal.valueOf(b.getCurrentQuantity())
                : BigDecimal.ZERO);
    }
}
