package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.ConsistencyDrift;
import ch.sghaier.mystocky.dto.produit.ConsistencyIssue;
import ch.sghaier.mystocky.dto.produit.ConsistencyReport;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class StockConsistencyChecker {

    private static final Set<String> LEGACY_LOCATION_PATTERNS = Set.of(
            "MAGASIN", "HOME", "DOMICILE", "STORE", "SHOP", "BOUTIQUE", "HOUSE"
    );

    private final JpaStockBalanceRepository stockBalanceRepository;
    private final JpaStockMovementRepository stockMovementRepository;
    private final JpaProductRepository productRepository;
    private final JpaStockLocationRepository stockLocationRepository;

    @Transactional(readOnly = true)
    public ConsistencyReport check() {
        List<ConsistencyIssue> issues = new ArrayList<>();
        List<ConsistencyDrift> drifts = new ArrayList<>();

        List<ProductJpa> allProducts = productRepository.findAll();
        List<StockLocationJpa> allLocations = stockLocationRepository.findAll();
        List<StockBalanceJpa> allBalances = stockBalanceRepository.findAll();
        List<StockMovementJpa> allMovements = stockMovementRepository.findAll();

        Set<String> productIds = allProducts.stream()
                .map(ProductJpa::getId).collect(Collectors.toSet());
        Set<String> allLocationCodes = allLocations.stream()
                .map(StockLocationJpa::getCode).collect(Collectors.toSet());

        for (StockBalanceJpa balance : allBalances) {
            String pid = balance.getProductId();
            String loc = balance.getLocationCode();

            if (pid != null && !productIds.contains(pid)) {
                issues.add(ConsistencyIssue.warning("UNKNOWN_PRODUCT", pid, null, loc, null,
                        "Balance references unknown/deleted product: " + pid));
            }
            if (loc != null && !allLocationCodes.contains(loc)) {
                issues.add(ConsistencyIssue.warning("UNKNOWN_LOCATION", pid, null, loc, null,
                        "Balance references unknown location: " + loc));
            }
            if (balance.getCurrentQuantity() != null && balance.getCurrentQuantity() < 0) {
                issues.add(ConsistencyIssue.warning("NEGATIVE_BALANCE", pid, null, loc, null,
                        "Negative quantity: " + balance.getCurrentQuantity()));
            }
        }

        Map<String, BigDecimal> expectedBalances = computeExpectedBalances(allMovements);
        Map<String, StockBalanceJpa> balanceMap = allBalances.stream()
                .collect(Collectors.toMap(
                        b -> b.getProductId() + "|" + b.getLocationCode(),
                        b -> b, (a, b) -> a
                ));

        for (Map.Entry<String, BigDecimal> entry : expectedBalances.entrySet()) {
            StockBalanceJpa balance = balanceMap.get(entry.getKey());
            BigDecimal expected = entry.getValue();
            BigDecimal actual = balance != null
                    ? BigDecimal.valueOf(balance.getCurrentQuantity() != null ? balance.getCurrentQuantity() : 0.0)
                    : BigDecimal.ZERO;
            if (expected.compareTo(actual) != 0) {
                String[] parts = entry.getKey().split("\\|", 2);
                drifts.add(new ConsistencyDrift(
                        parts.length > 0 ? parts[0] : null, null,
                        parts.length > 1 ? parts[1] : null, null,
                        actual, expected, expected.subtract(actual)
                ));
            }
        }

        // Detect orphan balances
        long orphanBalancesCount = 0;
        for (StockBalanceJpa balance : allBalances) {
            String key = balance.getProductId() + "|" + balance.getLocationCode();
            if (!expectedBalances.containsKey(key)) {
                orphanBalancesCount++;
            }
        }

        long unknownLocationsCount = issues.stream().filter(i -> "UNKNOWN_LOCATION".equals(i.type())).count();
        long unknownProductsCount = issues.stream().filter(i -> "UNKNOWN_PRODUCT".equals(i.type())).count();
        long negativeBalancesCount = issues.stream().filter(i -> "NEGATIVE_BALANCE".equals(i.type())).count();
        long quantityDriftsCount = drifts.size();

        boolean consistent = drifts.isEmpty() && orphanBalancesCount == 0
                && unknownLocationsCount == 0 && unknownProductsCount == 0;

        BigDecimal integrityScore = computeIntegrityScore(
                allBalances.size(), quantityDriftsCount, orphanBalancesCount,
                unknownLocationsCount, unknownProductsCount
        );

        return new ConsistencyReport(
                LocalDateTime.now(),
                allProducts.size(), allLocations.size(), 0,
                allBalances.size(), allMovements.size(),
                0, (int) orphanBalancesCount, 0,
                (int) negativeBalancesCount, (int) unknownLocationsCount, 0,
                (int) unknownProductsCount, 0, 0, 0, 0,
                (int) quantityDriftsCount, 0, 0, 0,
                consistent, integrityScore, false,
                consistent ? "OK" : (!drifts.isEmpty() ? "DRIFTS_DETECTED" : "WARNING"),
                issues, drifts
        );
    }

    @Transactional(readOnly = true)
    public ConsistencyReport dryRunRebuild() {
        List<ConsistencyIssue> issues = new ArrayList<>();
        List<ConsistencyDrift> drifts = new ArrayList<>();

        List<ProductJpa> allProducts = productRepository.findAll();
        List<StockLocationJpa> allLocations = stockLocationRepository.findAll();
        List<StockBalanceJpa> allBalances = stockBalanceRepository.findAll();
        List<StockMovementJpa> allMovements = stockMovementRepository.findAll();

        Set<String> productIds = allProducts.stream()
                .map(ProductJpa::getId).collect(Collectors.toSet());
        Set<String> allLocationCodes = allLocations.stream()
                .map(StockLocationJpa::getCode).collect(Collectors.toSet());

        Map<String, BigDecimal> expectedBalances = computeExpectedBalances(allMovements);
        Map<String, StockBalanceJpa> currentBalanceMap = allBalances.stream()
                .collect(Collectors.toMap(
                        b -> b.getProductId() + "|" + b.getLocationCode(),
                        b -> b, (a, b) -> a
                ));

        int balancesToCreate = 0;
        int balancesToUpdate = 0;
        int balancesToDelete = 0;

        for (Map.Entry<String, BigDecimal> entry : expectedBalances.entrySet()) {
            StockBalanceJpa current = currentBalanceMap.get(entry.getKey());
            if (current == null) {
                balancesToCreate++;
                String[] parts = entry.getKey().split("\\|", 2);
                if (entry.getValue().compareTo(BigDecimal.ZERO) != 0) {
                    drifts.add(new ConsistencyDrift(
                            parts.length > 0 ? parts[0] : null, null,
                            parts.length > 1 ? parts[1] : null, null,
                            BigDecimal.ZERO, entry.getValue(), entry.getValue()
                    ));
                }
            } else {
                BigDecimal currentQty = BigDecimal.valueOf(current.getCurrentQuantity() != null ? current.getCurrentQuantity() : 0.0);
                if (entry.getValue().compareTo(currentQty) != 0) {
                    balancesToUpdate++;
                    String[] parts = entry.getKey().split("\\|", 2);
                    drifts.add(new ConsistencyDrift(
                            parts.length > 0 ? parts[0] : null, null,
                            parts.length > 1 ? parts[1] : null, null,
                            currentQty, entry.getValue(), entry.getValue().subtract(currentQty)
                    ));
                }
            }
        }

        for (StockBalanceJpa balance : allBalances) {
            String key = balance.getProductId() + "|" + balance.getLocationCode();
            if (!expectedBalances.containsKey(key)) {
                balancesToDelete++;
            }
        }

        for (StockBalanceJpa balance : allBalances) {
            String pid = balance.getProductId();
            String loc = balance.getLocationCode();
            if (pid != null && !productIds.contains(pid)) {
                issues.add(ConsistencyIssue.warning("UNKNOWN_PRODUCT", pid, null, loc, null, "Unknown product"));
            }
            if (loc != null && !allLocationCodes.contains(loc)) {
                issues.add(ConsistencyIssue.warning("UNKNOWN_LOCATION", pid, null, loc, null, "Unknown location: " + loc));
            }
        }

        boolean consistent = drifts.isEmpty() && balancesToCreate == 0 && balancesToDelete == 0;
        BigDecimal integrityScore = computeIntegrityScore(
                allBalances.size(), drifts.size(), 0, 0, 0
        );

        return new ConsistencyReport(
                LocalDateTime.now(), allProducts.size(), allLocations.size(), 0,
                allBalances.size(), allMovements.size(),
                balancesToCreate, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                drifts.size(), balancesToCreate, balancesToUpdate, balancesToDelete,
                consistent, integrityScore, true,
                consistent ? "OK" : "WOULD_CHANGE", issues, drifts
        );
    }

    static Map<String, BigDecimal> computeExpectedBalances(List<StockMovementJpa> movements) {
        List<StockMovementJpa> sorted = movements.stream()
                .sorted((a, b) -> {
                    if (a.getTimestamp() == null && b.getTimestamp() == null) return 0;
                    if (a.getTimestamp() == null) return -1;
                    if (b.getTimestamp() == null) return 1;
                    return a.getTimestamp().compareTo(b.getTimestamp());
                })
                .toList();

        Map<String, BigDecimal> expected = new LinkedHashMap<>();
        for (StockMovementJpa m : sorted) {
            if (m.getProductId() == null || m.getQuantite() == null) continue;
            BigDecimal qty = BigDecimal.valueOf(m.getQuantite());
            String type = m.getType();
            if (type == null) continue;

            switch (type) {
                case "IN", "INITIALIZATION", "ENTRY" -> {
                    String loc = m.getLocalisationDestination() != null ? m.getLocalisationDestination() : m.getLocalisationSource();
                    if (loc != null) {
                        expected.merge(m.getProductId() + "|" + loc, qty, BigDecimal::add);
                    }
                }
                case "OUT", "EXIT" -> {
                    String loc = m.getLocalisationSource();
                    if (loc != null) {
                        expected.merge(m.getProductId() + "|" + loc, qty.negate(), BigDecimal::add);
                    }
                }
                case "TRANSFER" -> {
                    if (m.getLocalisationSource() != null) {
                        expected.merge(m.getProductId() + "|" + m.getLocalisationSource(), qty.negate(), BigDecimal::add);
                    }
                    if (m.getLocalisationDestination() != null) {
                        expected.merge(m.getProductId() + "|" + m.getLocalisationDestination(), qty, BigDecimal::add);
                    }
                }
            }
        }
        return expected;
    }

    private static BigDecimal computeIntegrityScore(int totalBalances, long drifts, long orphans,
                                                     long unknownLocations, long unknownProducts) {
        if (totalBalances == 0) return BigDecimal.valueOf(100);
        long totalIssues = drifts + orphans + unknownLocations + unknownProducts;
        double score = Math.max(0, 100.0 - (totalIssues * 100.0 / Math.max(totalBalances, 1)));
        return BigDecimal.valueOf(Math.round(score * 100) / 100.0);
    }
}
