package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.inventory.domain.vo.StockKey;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@ReadDomain(ReadDomainType.ANALYTICAL)
public class StockProjectionService {

    private static final int PAGE_SIZE = 5000;

    private final JpaStockMovementRepository movementRepository;

    @Value("${inventory.read.strategy:LEGACY}")
    private String readStrategy;

    public enum ReadStrategy { LEGACY, HYBRID, PROJECTION }

    public boolean isActive() {
        try { return ReadStrategy.valueOf(readStrategy) != ReadStrategy.LEGACY; }
        catch (IllegalArgumentException e) { return false; }
    }

    public ReadStrategy currentStrategy() {
        try { return ReadStrategy.valueOf(readStrategy); }
        catch (IllegalArgumentException e) { return ReadStrategy.LEGACY; }
    }

    public Map<StockKey, StockItemProjection> computeCurrentStock() {
        Map<StockKey, Double> quantities = new HashMap<>();
        Map<StockKey, LocalDateTime> lastTimestamps = new HashMap<>();
        Map<StockKey, String> unitCodes = new HashMap<>();

        int page = 0;
        Page<StockMovementJpa> movementPage;
        do {
            movementPage = movementRepository.findAllByOrderByTimestampDesc(PageRequest.of(page, PAGE_SIZE));
            for (StockMovementJpa m : movementPage) {
                if (m.getProduct() == null || m.getQuantite() == null || m.getType() == null) continue;
                applyMovement(quantities, lastTimestamps, unitCodes, m);
            }
            page++;
        } while (movementPage.hasNext());

        Map<StockKey, StockItemProjection> result = new HashMap<>();
        for (Map.Entry<StockKey, Double> entry : quantities.entrySet()) {
            StockKey key = entry.getKey();
            result.put(key, new StockItemProjection(
                key.productId(), key.locationCode(), key.unit(),
                unitCodes.get(key),
                entry.getValue(),
                lastTimestamps.get(key),
                StockItemProjection.ProjectionSource.FULL_REBUILD
            ));
        }
        log.info("[STOCK_PROJECTION] Full rebuild complete: {} keys", result.size());
        return result;
    }

    public Map<StockKey, StockItemProjection> computeStockForProducts(Set<String> productIds) {
        Map<StockKey, StockItemProjection> result = new HashMap<>();
        for (String pid : productIds) {
            List<StockMovementJpa> movements = movementRepository.findByProduct_Id(pid);
            Map<StockKey, Double> quantities = new HashMap<>();
            Map<StockKey, LocalDateTime> timestamps = new HashMap<>();
            Map<StockKey, String> unitCodes = new HashMap<>();
            for (StockMovementJpa m : movements) {
                if (m.getQuantite() == null || m.getType() == null) continue;
                applyMovement(quantities, timestamps, unitCodes, m);
            }
            for (Map.Entry<StockKey, Double> e : quantities.entrySet()) {
                StockKey key = e.getKey();
                result.put(key, new StockItemProjection(
                    key.productId(), key.locationCode(), key.unit(),
                    unitCodes.get(key), e.getValue(), timestamps.get(key),
                    StockItemProjection.ProjectionSource.FULL_REBUILD
                ));
            }
        }
        return result;
    }

    public Optional<StockItemProjection> getStock(String productId, String locationCode, String unit) {
        if (!isActive()) return Optional.empty();
        List<StockMovementJpa> movements = movementRepository.findByProduct_Id(productId);
        Map<StockKey, Double> quantities = new HashMap<>();
        Map<StockKey, LocalDateTime> timestamps = new HashMap<>();
        Map<StockKey, String> unitCodes = new HashMap<>();
        for (StockMovementJpa m : movements) {
            if (m.getQuantite() == null || m.getType() == null) continue;
            applyMovement(quantities, timestamps, unitCodes, m);
        }
        StockKey key = new StockKey(productId, locationCode, unit);
        Double qty = quantities.get(key);
        if (qty == null) return Optional.empty();
        return Optional.of(new StockItemProjection(
            productId, locationCode, unit, unitCodes.get(key), qty, timestamps.get(key),
            StockItemProjection.ProjectionSource.FULL_REBUILD
        ));
    }

    public List<StockItemProjection> getLocationStock(String locationCode) {
        if (!isActive()) return List.of();
        Map<StockKey, Double> quantities = new HashMap<>();
        Map<StockKey, LocalDateTime> timestamps = new HashMap<>();
        Map<StockKey, String> unitCodes = new HashMap<>();

        List<StockMovementJpa> sourceMovements = movementRepository.findByFromLocationCode(locationCode);
        List<StockMovementJpa> destMovements = movementRepository.findByToLocationCode(locationCode);
        for (StockMovementJpa m : sourceMovements) {
            if (m.getQuantite() == null || m.getType() == null) continue;
            applyMovement(quantities, timestamps, unitCodes, m);
        }
        for (StockMovementJpa m : destMovements) {
            if (m.getQuantite() == null || m.getType() == null) continue;
            applyMovement(quantities, timestamps, unitCodes, m);
        }

        return quantities.entrySet().stream()
            .filter(e -> e.getKey().locationCode().equals(locationCode))
            .map(e -> new StockItemProjection(
                e.getKey().productId(), e.getKey().locationCode(), e.getKey().unit(),
                unitCodes.get(e.getKey()), e.getValue(), timestamps.get(e.getKey()),
                StockItemProjection.ProjectionSource.FULL_REBUILD
            ))
            .collect(Collectors.toList());
    }

    private void applyMovement(Map<StockKey, Double> quantities, Map<StockKey, LocalDateTime> lastTimestamps,
                               Map<StockKey, String> unitCodes, StockMovementJpa m) {
        String type = m.getType();
        String pid = m.getProductId();
        if (pid == null) return;
        String unit = m.getUnite();
        double qty = m.getQuantite();

        if (isIncrement(type)) {
            String loc = m.getLocalisationDestination() != null ? m.getLocalisationDestination() : m.getLocalisationSource();
            if (loc != null) apply(quantities, lastTimestamps, unitCodes, pid, loc, unit, m.getUnitCode(), qty, m.getTimestamp());
        } else if (isDecrement(type)) {
            String loc = m.getLocalisationSource() != null ? m.getLocalisationSource() : m.getLocalisationDestination();
            if (loc != null) apply(quantities, lastTimestamps, unitCodes, pid, loc, unit, m.getUnitCode(), -qty, m.getTimestamp());
        } else if ("TRANSFER".equals(type)) {
            if (m.getLocalisationSource() != null)
                apply(quantities, lastTimestamps, unitCodes, pid, m.getLocalisationSource(), unit, m.getUnitCode(), -qty, m.getTimestamp());
            if (m.getLocalisationDestination() != null)
                apply(quantities, lastTimestamps, unitCodes, pid, m.getLocalisationDestination(), unit, m.getUnitCode(), qty, m.getTimestamp());
        } else if (isAdjustment(type)) {
            String loc = m.getLocalisationDestination() != null ? m.getLocalisationDestination() : m.getLocalisationSource();
            if (loc != null) apply(quantities, lastTimestamps, unitCodes, pid, loc, unit, m.getUnitCode(), qty, m.getTimestamp());
        }
    }

    private void apply(Map<StockKey, Double> quantities, Map<StockKey, LocalDateTime> lastTimestamps,
                       Map<StockKey, String> unitCodes, String pid, String loc, String unit, String unitCode,
                       double qty, LocalDateTime ts) {
        StockKey key = new StockKey(pid, loc, unit);
        quantities.merge(key, qty, Double::sum);
        if (ts != null) {
            lastTimestamps.merge(key, ts, (a, b) -> a.isAfter(b) ? a : b);
        }
        if (unitCode != null) {
            unitCodes.putIfAbsent(key, unitCode);
        }
    }

    private boolean isIncrement(String type) {
        return "IN".equals(type) || "PURCHASE_IN".equals(type) || "SALE_IN".equals(type)
            || "STOCK_IN".equals(type) || "RETURN_IN".equals(type)
            || "TRANSFER_IN".equals(type) || "INITIALIZATION".equals(type);
    }

    private boolean isDecrement(String type) {
        return "OUT".equals(type) || "PURCHASE_OUT".equals(type) || "SALE_OUT".equals(type)
            || "STOCK_OUT".equals(type) || "RETURN_OUT".equals(type)
            || "TRANSFER_OUT".equals(type);
    }

    private boolean isAdjustment(String type) {
        return "ADJUSTMENT".equals(type) || "ADJUSTMENT_IN".equals(type) || "ADJUSTMENT_OUT".equals(type);
    }
}
