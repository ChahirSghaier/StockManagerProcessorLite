package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.DriftRecord;
import ch.sghaier.mystocky.dto.produit.ReconciliationReport;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.services.StockWriteService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class StockReconciliationService {

    private final JpaStockBalanceRepository stockBalanceRepository;
    private final JpaStockMovementRepository stockMovementRepository;
    private final StockWriteService stockWriteService;

    public ReconciliationReport reconcileAll() {
        return reconcile(false);
    }

    public ReconciliationReport reconcileAndHeal() {
        return reconcile(true);
    }

    private ReconciliationReport reconcile(boolean autoHeal) {
        List<StockBalanceJpa> balances = stockBalanceRepository.findAll();
        Map<String, List<StockMovementJpa>> movementsByProduct = groupMovementsByProduct(balances);

        List<DriftRecord> drifts = new ArrayList<>();
        int autoHealed = 0;

        for (StockBalanceJpa balance : balances) {
            BigDecimal expected = computeExpectedQuantity(
                    balance.getProductId(),
                    balance.getLocationCode(),
                    movementsByProduct.getOrDefault(balance.getProductId(), List.of())
            );
            BigDecimal actual = BigDecimal.valueOf(balance.getCurrentQuantity() != null ? balance.getCurrentQuantity() : 0.0);

            if (expected.compareTo(actual) != 0) {
                var drift = new DriftRecord(
                        balance.getProductId(),
                        null,
                        balance.getLocationCode(),
                        null,
                        expected,
                        actual,
                        expected.subtract(actual)
                );
                drifts.add(drift);
                log.warn("Drift detected: product={} location={} expected={} actual={} delta={}",
                        drift.productId(), drift.locationCode(),
                        drift.expected(), drift.actual(), drift.delta());

                if (autoHeal) {
                    healThroughPipeline(balance, expected, actual);
                    autoHealed++;
                }
            }
        }

        log.info("Reconciliation complete: {} balances checked, {} drifts found, {} auto-healed",
                balances.size(), drifts.size(), autoHealed);
        return new ReconciliationReport(
                LocalDateTime.now(),
                balances.size(),
                drifts.size(),
                autoHealed,
                drifts
        );
    }

    public DriftRecord healOne(String productId, String locationCode) {
        List<StockBalanceJpa> balances = stockBalanceRepository
                .findAllByProductIdAndLocationCode(productId, locationCode);
        if (balances.isEmpty()) {
            log.warn("No StockBalance found for product={} location={}", productId, locationCode);
            return null;
        }

        List<StockMovementJpa> movements = stockMovementRepository.findByProduct_Id(productId);
        BigDecimal expected = computeExpectedQuantity(productId, locationCode, movements);
        BigDecimal actual = balances.stream()
                .map(b -> BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        if (expected.compareTo(actual) != 0) {
            healThroughPipeline(balances.get(0), expected, actual);
            log.info("Healed one: product={} location={} {} -> {}",
                    productId, locationCode, actual, expected);
        }

        return new DriftRecord(productId, null, locationCode, null,
                expected, actual, expected.subtract(actual));
    }

    private Map<String, List<StockMovementJpa>> groupMovementsByProduct(List<StockBalanceJpa> balances) {
        Map<String, List<StockMovementJpa>> map = new LinkedHashMap<>();
        for (StockBalanceJpa balance : balances) {
            String pid = balance.getProductId();
            if (pid != null && !map.containsKey(pid)) {
                map.put(pid, stockMovementRepository.findByProduct_Id(pid));
            }
        }
        return map;
    }

    private void healThroughPipeline(StockBalanceJpa balance, BigDecimal expected, BigDecimal actual) {
        BigDecimal delta = expected.subtract(actual);
        if (delta.compareTo(BigDecimal.ZERO) == 0) return;

        MovementType type = delta.compareTo(BigDecimal.ZERO) > 0 ? MovementType.IN : MovementType.OUT;
        BigDecimal quantity = delta.abs();
        String location = balance.getLocationCode();

        ch.sghaier.mystocky.dto.stock.StockMovementCommand movement =
                ch.sghaier.mystocky.dto.stock.StockMovementCommand.builder()
                .id(UUID.randomUUID().toString())
                .produitId(balance.getProductId())
                .sku(balance.getProductId())
                .unite(null)
                .quantite(quantity)
                .type(type)
                .localisationSource(type == MovementType.OUT ? location : null)
                .localisationDestination(type == MovementType.IN ? location : null)
                .origin("RECONCILIATION")
                .originType(OriginType.SYSTEM)
                .notes("Auto-healed by reconciliation: " + actual + " -> " + expected)
                .timestamp(LocalDateTime.now())
                .build();

        stockWriteService.writeStockChange(movement);
        log.info("Healed through pipeline: product={} location={} {} -> {} (delta={})",
                balance.getProductId(), balance.getLocationCode(), actual, expected, delta);
    }

    static BigDecimal computeExpectedQuantity(
            String productId,
            String locationCode,
            List<StockMovementJpa> movements
    ) {
        BigDecimal total = BigDecimal.ZERO;
        for (StockMovementJpa m : movements) {
            total = total.add(contributionForLocation(m, locationCode));
        }
        return total;
    }

    static BigDecimal contributionForLocation(StockMovementJpa m, String locationCode) {
        String type = m.getType();
        if (type == null) return BigDecimal.ZERO;

        Double qty = m.getQuantite();
        if (qty == null) return BigDecimal.ZERO;
        BigDecimal qtyBD = BigDecimal.valueOf(qty);

        return switch (type) {
            case "IN", "INITIALIZATION" -> {
                String effectiveLoc = m.getLocalisationDestination() != null
                        ? m.getLocalisationDestination()
                        : m.getLocalisationSource();
                yield locationCode.equals(effectiveLoc) ? qtyBD : BigDecimal.ZERO;
            }
            case "OUT" -> {
                String src = m.getLocalisationSource();
                yield locationCode.equals(src) ? qtyBD.negate() : BigDecimal.ZERO;
            }
            case "TRANSFER" -> {
                BigDecimal result = BigDecimal.ZERO;
                if (locationCode.equals(m.getLocalisationSource())) {
                    result = result.add(qtyBD.negate());
                }
                if (locationCode.equals(m.getLocalisationDestination())) {
                    result = result.add(qtyBD);
                }
                yield result;
            }
            default -> BigDecimal.ZERO;
        };
    }
}
