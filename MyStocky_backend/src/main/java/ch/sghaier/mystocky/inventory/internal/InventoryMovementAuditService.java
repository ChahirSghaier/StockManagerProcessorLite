package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.acl.StockLegacyGateway;
import ch.sghaier.mystocky.inventory.domain.model.StockItem;
import ch.sghaier.mystocky.inventory.domain.vo.StockKey;
import ch.sghaier.mystocky.inventory.internal.InventoryDriftReport.DriftType;
import ch.sghaier.mystocky.inventory.internal.InventoryDriftReport.Severity;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class InventoryMovementAuditService {

    private final StockLegacyGateway legacyGateway;
    private final StockProjectionService projectionService;

    public List<InventoryDriftReport> scanActiveProducts() {
        return scanProductsWithBalances(false);
    }

    public List<InventoryDriftReport> scanActiveProductsDryRun() {
        return scanProductsWithBalances(true);
    }

    public List<InventoryDriftReport> scanProduct(String productId) {
        List<InventoryDriftReport> drifts = new ArrayList<>();
        drifts.addAll(checkDrift(productId));
        log.info("[STOCK_AUDIT] Scan complete for productId={}, drifts={}", productId, drifts.size());
        return drifts;
    }

    private List<InventoryDriftReport> scanProductsWithBalances(boolean dryRun) {
        List<InventoryDriftReport> allDrifts = new ArrayList<>();
        Map<StockKey, StockItemProjection> fullProjection = projectionService.computeCurrentStock();

        Map<String, List<Map.Entry<StockKey, StockItemProjection>>> byProduct =
            fullProjection.entrySet().stream()
                .collect(java.util.stream.Collectors.groupingBy(e -> e.getKey().productId()));

        for (Map.Entry<String, List<Map.Entry<StockKey, StockItemProjection>>> entry : byProduct.entrySet()) {
            List<InventoryDriftReport> drifts = checkDrift(entry.getKey(), entry.getValue());
            allDrifts.addAll(drifts);
            if (!drifts.isEmpty() && dryRun) {
                log.warn("[STOCK_AUDIT] Drift detected for productId={}: {} issues", entry.getKey(), drifts.size());
            }
        }

        if (dryRun) {
            log.info("[STOCK_AUDIT] Dry run complete: {} products scanned, {} drifts found",
                byProduct.size(), allDrifts.size());
        }

        return allDrifts;
    }

    private List<InventoryDriftReport> checkDrift(String productId) {
        Map<StockKey, StockItemProjection> projection = projectionService.computeStockForProducts(Set.of(productId));
        return checkDrift(productId, new ArrayList<>(projection.entrySet()));
    }

    private List<InventoryDriftReport> checkDrift(String productId,
                                                   List<Map.Entry<StockKey, StockItemProjection>> projectionEntries) {
        List<InventoryDriftReport> drifts = new ArrayList<>();
        List<StockItem> balances = legacyGateway.findBalancesByProduct(productId);

        Map<String, Map<String, StockItem>> balanceByLocUnit = new HashMap<>();
        for (StockItem b : balances) {
            balanceByLocUnit.computeIfAbsent(b.getLocationCode(), k -> new HashMap<>())
                .put(b.getUnitName(), b);
        }

        Set<String> matchedLocUnits = new HashSet<>();

        for (Map.Entry<StockKey, StockItemProjection> entry : projectionEntries) {
            StockKey key = entry.getKey();
            StockItemProjection proj = entry.getValue();
            String locUnit = key.locationCode() + "::" + key.unit();
            matchedLocUnits.add(locUnit);

            Map<String, StockItem> unitMap = balanceByLocUnit.get(key.locationCode());
            StockItem balance = unitMap != null ? unitMap.get(key.unit()) : null;
            double balanceQty = balance != null ? balance.getCurrentQuantity() : 0.0;
            double projQty = proj.quantity();
            double tolerance = 0.001;

            if (Math.abs(projQty - balanceQty) > tolerance) {
                Severity severity = Math.abs(projQty - balanceQty) > 10 ? Severity.HIGH : Severity.MEDIUM;
                drifts.add(new InventoryDriftReport(
                    productId, key.locationCode(), key.unit(),
                    DriftType.QUANTITY_MISMATCH, projQty, balanceQty, severity, LocalDateTime.now()
                ));
                log.warn("[STOCK_AUDIT] QUANTITY_MISMATCH productId={} location={} unit={} projection={} balance={}",
                    productId, key.locationCode(), key.unit(), projQty, balanceQty);
            }

            if (balance == null && Math.abs(projQty) > tolerance) {
                drifts.add(new InventoryDriftReport(
                    productId, key.locationCode(), key.unit(),
                    DriftType.ORPHAN_MOVEMENT, projQty, 0, Severity.LOW, LocalDateTime.now()
                ));
                log.info("[STOCK_AUDIT] ORPHAN_MOVEMENT productId={} location={} unit={} qty={}",
                    productId, key.locationCode(), key.unit(), projQty);
            }
        }

        for (Map.Entry<String, Map<String, StockItem>> locEntry : balanceByLocUnit.entrySet()) {
            for (Map.Entry<String, StockItem> unitEntry : locEntry.getValue().entrySet()) {
                String locUnit = locEntry.getKey() + "::" + unitEntry.getKey();
                if (!matchedLocUnits.contains(locUnit)) {
                    double qty = unitEntry.getValue().getCurrentQuantity();
                    drifts.add(new InventoryDriftReport(
                        productId, locEntry.getKey(), unitEntry.getKey(),
                        DriftType.QUANTITY_MISMATCH, 0, qty, Severity.MEDIUM, LocalDateTime.now()
                    ));
                    log.warn("[STOCK_AUDIT] MISSING_MOVEMENT productId={} location={} unit={} balanceWithoutMovement={}",
                        productId, locEntry.getKey(), unitEntry.getKey(), qty);
                }
            }
        }

        return drifts;
    }
}
