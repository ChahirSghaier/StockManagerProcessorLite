package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.ConsistencyDrift;
import ch.sghaier.mystocky.dto.produit.ConsistencyIssue;
import ch.sghaier.mystocky.dto.produit.RebuildReport;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.inventory.internal.ReadDomain;
import ch.sghaier.mystocky.inventory.internal.ReadDomainType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@ReadDomain(ReadDomainType.ANALYTICAL)
public class StockBalanceRebuildService {

    private final JpaStockBalanceRepository stockBalanceRepository;
    private final JpaStockMovementRepository stockMovementRepository;
    private final JpaProductRepository productRepository;
    private final JpaStockLocationRepository stockLocationRepository;
    private final StockConsistencyChecker consistencyChecker;

    @Transactional
    public RebuildReport rebuildAll() {
        long start = System.currentTimeMillis();

        List<ProductJpa> allProducts = productRepository.findAll();
        List<StockLocationJpa> allLocations = stockLocationRepository.findAll();
        List<StockMovementJpa> allMovements = stockMovementRepository.findAll();

        Set<String> productIds = allProducts.stream()
                .map(ProductJpa::getId).collect(Collectors.toSet());
        Set<String> locationCodes = allLocations.stream()
                .map(StockLocationJpa::getCode).collect(Collectors.toSet());

        return doRebuild(allMovements, allProducts.size(), allLocations.size(),
                productIds, locationCodes, start);
    }

    @Transactional
    public RebuildReport rebuildProduct(String productId) {
        long start = System.currentTimeMillis();

        List<ProductJpa> allProducts = productRepository.findAll();
        List<StockLocationJpa> allLocations = stockLocationRepository.findAll();
        List<StockMovementJpa> productMovements = stockMovementRepository.findByProduct_Id(productId);

        Set<String> productIds = allProducts.stream()
                .map(ProductJpa::getId).collect(Collectors.toSet());
        Set<String> locationCodes = allLocations.stream()
                .map(StockLocationJpa::getCode).collect(Collectors.toSet());

        stockBalanceRepository.deleteByProduct_Id(productId);

        return doRebuild(productMovements, allProducts.size(), allLocations.size(),
                productIds, locationCodes, start);
    }

    @Transactional
    public RebuildReport rebuildLocation(String locationCode) {
        long start = System.currentTimeMillis();

        List<ProductJpa> allProducts = productRepository.findAll();
        List<StockLocationJpa> allLocations = stockLocationRepository.findAll();
        List<StockMovementJpa> allMovements = stockMovementRepository.findAll();

        Set<String> productIds = allProducts.stream()
                .map(ProductJpa::getId).collect(Collectors.toSet());
        Set<String> locationCodes = allLocations.stream()
                .map(StockLocationJpa::getCode).collect(Collectors.toSet());

        List<StockBalanceJpa> locationBalances = stockBalanceRepository.findByLocationCode(locationCode);
        stockBalanceRepository.deleteAll(locationBalances);

        return doRebuild(allMovements, allProducts.size(), allLocations.size(),
                productIds, locationCodes, start);
    }

    private RebuildReport doRebuild(
            List<StockMovementJpa> movements,
            int totalProducts,
            int totalLocations,
            Set<String> validProductIds,
            Set<String> validLocationCodes,
            long startTime
    ) {
        Map<String, BigDecimal> expectedBalances = StockConsistencyChecker.computeExpectedBalances(movements);
        List<StockBalanceJpa> currentBalances = stockBalanceRepository.findAll();

        Map<String, StockBalanceJpa> currentBalanceMap = currentBalances.stream()
                .collect(Collectors.toMap(
                        b -> b.getProductId() + "|" + b.getLocationCode(),
                        b -> b,
                        (a, b) -> a
                ));

        int created = 0;
        int updated = 0;
        int deleted = 0;
        int skipped = 0;
        List<ConsistencyIssue> unresolved = new ArrayList<>();
        List<ConsistencyDrift> unresolvedDrifts = new ArrayList<>();

        List<StockBalanceJpa> toSave = new ArrayList<>();
        List<StockBalanceJpa> toDelete = new ArrayList<>();

        for (Map.Entry<String, BigDecimal> entry : expectedBalances.entrySet()) {
            String[] parts = entry.getKey().split("\\|", 2);
            String pid = parts.length > 0 ? parts[0] : null;
            String loc = parts.length > 1 ? parts[1] : null;

            if (pid != null && !validProductIds.contains(pid)) {
                skipped++;
                unresolved.add(ConsistencyIssue.warning(
                        "UNKNOWN_PRODUCT", pid, null, loc, null,
                        "Cannot rebuild: product not found: " + pid));
                continue;
            }
            if (loc != null && !validLocationCodes.contains(loc)) {
                skipped++;
                unresolved.add(ConsistencyIssue.warning(
                        "UNKNOWN_LOCATION", pid, null, loc, null,
                        "Cannot rebuild: location not found: " + loc));
                continue;
            }

            String key = entry.getKey();
            StockBalanceJpa existing = currentBalanceMap.get(key);

            if (existing == null) {
                StockLocationJpa location = loc != null ? stockLocationRepository.findByCode(loc).orElse(null) : null;
                StockBalanceJpa newBalance = new StockBalanceJpa();
                newBalance.setProduct(productRepository.getReferenceById(pid));
                newBalance.setLocation(location);
                newBalance.setCurrentQuantity(entry.getValue().doubleValue());
                newBalance.setReservedQuantity(0.0);
                newBalance.setCreatedAt(LocalDateTime.now());
                newBalance.setUpdatedAt(LocalDateTime.now());
                toSave.add(newBalance);
                created++;
            } else {
                BigDecimal currentQty = BigDecimal.valueOf(
                        existing.getCurrentQuantity() != null ? existing.getCurrentQuantity() : 0.0
                );
                if (entry.getValue().compareTo(currentQty) != 0) {
                    existing.setCurrentQuantity(entry.getValue().doubleValue());
                    existing.setUpdatedAt(LocalDateTime.now());
                    toSave.add(existing);
                    updated++;
                }
            }
        }

        for (StockBalanceJpa balance : currentBalances) {
            String key = balance.getProductId() + "|" + balance.getLocationCode();
            if (!expectedBalances.containsKey(key)) {
                toDelete.add(balance);
                deleted++;
            }
        }

        if (!toSave.isEmpty()) stockBalanceRepository.saveAll(toSave);
        if (!toDelete.isEmpty()) stockBalanceRepository.deleteAll(toDelete);

        long durationMs = System.currentTimeMillis() - startTime;

        List<ConsistencyDrift> postDrifts = new ArrayList<>();
        List<StockBalanceJpa> afterBalances = stockBalanceRepository.findAll();
        Map<String, StockBalanceJpa> afterMap = afterBalances.stream()
                .collect(Collectors.toMap(
                        b -> b.getProductId() + "|" + b.getLocationCode(),
                        b -> b,
                        (a, b) -> a
                ));

        for (Map.Entry<String, BigDecimal> entry : expectedBalances.entrySet()) {
            StockBalanceJpa after = afterMap.get(entry.getKey());
            BigDecimal actualQty = after != null
                    ? BigDecimal.valueOf(after.getCurrentQuantity() != null ? after.getCurrentQuantity() : 0.0)
                    : BigDecimal.ZERO;
            if (entry.getValue().compareTo(actualQty) != 0) {
                String[] parts = entry.getKey().split("\\|", 2);
                postDrifts.add(new ConsistencyDrift(
                        parts.length > 0 ? parts[0] : null, null,
                        parts.length > 1 ? parts[1] : null, null,
                        actualQty, entry.getValue(),
                        entry.getValue().subtract(actualQty)
                ));
            }
        }

        int preDrifts = (int) currentBalances.stream()
                .filter(b -> {
                    String key = b.getProductId() + "|" + b.getLocationCode();
                    BigDecimal expected = expectedBalances.get(key);
                    BigDecimal current = BigDecimal.valueOf(b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0);
                    return expected != null && expected.compareTo(current) != 0;
                })
                .count();

        BigDecimal preScore = computeScore(afterBalances.size(), preDrifts, skipped);
        BigDecimal postScore = computeScore(afterBalances.size(), postDrifts.size(), 0);
        boolean success = postDrifts.isEmpty();

        log.info("Rebuild complete: created={} updated={} deleted={} skipped={} success={} duration={}ms",
                created, updated, deleted, skipped, success, durationMs);

        return new RebuildReport(
                LocalDateTime.now(),
                totalProducts,
                totalLocations,
                afterBalances.size(),
                movements.size(),
                created,
                updated,
                deleted,
                skipped,
                unresolved.size(),
                preDrifts,
                postDrifts.size(),
                preScore,
                postScore,
                success,
                durationMs,
                unresolved,
                postDrifts.isEmpty() ? List.of() : postDrifts
        );
    }

    private static BigDecimal computeScore(int total, int issues, int skipped) {
        if (total == 0) return BigDecimal.valueOf(100);
        double score = Math.max(0, 100.0 - ((issues + skipped) * 100.0 / Math.max(total, 1)));
        return BigDecimal.valueOf(Math.round(score * 100) / 100.0);
    }
}
