package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.inventory.internal.ReadDomain;
import ch.sghaier.mystocky.inventory.internal.ReadDomainType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Slf4j
@ReadDomain(ReadDomainType.OPERATIONAL)
public class StockBalanceService {

    private final JpaStockBalanceRepository stockBalanceRepo;
    private final JpaStockLocationRepository stockLocationRepo;
    private final JpaProductRepository productRepository;

    @Transactional
    public void applyDelta(String productId, String locationCode, String baseUnit, BigDecimal delta) {
        if (locationCode == null || locationCode.isBlank()) {
            log.warn("applyDelta: locationCode vide pour productId={}", productId);
            return;
        }
        productRepository.lockProductRowForUpdate(productId);
        StockLocationJpa location = stockLocationRepo.findByCode(locationCode).orElse(null);
        if (location == null) {
            log.warn("applyDelta: location non trouvée code={} pour productId={}", locationCode, productId);
            return;
        }
        String unit = baseUnit != null ? baseUnit : "piece";

        StockBalanceJpa balance = stockBalanceRepo
                .findByProductIdAndLocationCode(productId, locationCode)
                .orElseGet(() -> {
                    StockBalanceJpa b = new StockBalanceJpa();
                    b.setProduct(productRepository.getReferenceById(productId));
                    b.setLocation(location);
                    b.setBaseUnit(unit);
                    b.setCurrentQuantity(0.0);
                    b.setReservedQuantity(0.0);
                    b.setCreatedAt(LocalDateTime.now());
                    b.setUpdatedAt(LocalDateTime.now());
                    return b;
                });

        double newQuantity = (balance.getCurrentQuantity() != null ? balance.getCurrentQuantity() : 0.0)
                + (delta != null ? delta.doubleValue() : 0.0);
        balance.setCurrentQuantity(newQuantity);
        balance.setLastMovementTimestamp(LocalDateTime.now());
        balance.setUpdatedAt(LocalDateTime.now());
        stockBalanceRepo.save(balance);
    }

    public StockBalanceJpa findByKey(String productId, String locationCode, String baseUnit) {
        if (locationCode == null || locationCode.isBlank()) return null;
        return stockBalanceRepo
                .findByProductIdAndLocationCode(productId, locationCode)
                .orElse(null);
    }
}
