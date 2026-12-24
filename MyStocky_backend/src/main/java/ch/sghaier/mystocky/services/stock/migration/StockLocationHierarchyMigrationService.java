package ch.sghaier.mystocky.services.stock.migration;

import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.services.stock.StockLocationPolicy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class StockLocationHierarchyMigrationService {

    private static final double FAIL_THRESHOLD = 0.10;
    private static final double CERTAIN_THRESHOLD = 0.9;
    private static final double HEURISTIC_MIN_SCORE = 0.5;

    private final JpaStockLocationRepository stockLocationRepo;
    private final JpaStockBalanceRepository stockBalanceRepo;
    private final JpaStockMovementRepository stockMovementRepo;
    private final StockLocationPolicy stockLocationPolicy;

    @Transactional(readOnly = true)
    public MigrationReport runDryRun() {
        log.info("=== Migration parentId DRY RUN ===");

        List<StockLocationJpa> allLocations = stockLocationRepo.findAll();
        List<StockLocationJpa> activeStores = stockLocationRepo.findByActiveTrueAndType(LocationType.STORE);
        Map<String, Integer> storeActivity = computeStoreActivity(activeStores);

        List<LocationMigrationResult> results = new ArrayList<>();
        List<String> warnings = new ArrayList<>();

        for (StockLocationJpa location : allLocations) {
            LocationMigrationResult result = analyzeLocation(location, activeStores, storeActivity);
            results.add(result);
        }

        warnIfMultiStore(activeStores, warnings);
        warnIfNoStore(activeStores, warnings);

        MigrationReport report = MigrationReport.create(results, warnings);

        MigrationSummary summary = report.summary();
        log.info("Migration dry-run: total={} certain={} heuristic={} failed={} failRate={}",
                summary.total(), summary.certain(), summary.heuristic(), summary.failed(),
                String.format("%.4f", summary.failRate()));

        if (summary.failRate() > FAIL_THRESHOLD) {
            String msg = String.format("Fail rate %.2f exceeds threshold %.2f â€” %d locations cannot be assigned a parent",
                    summary.failRate(), FAIL_THRESHOLD, summary.failed());
            log.error(msg);
            warnings.add(msg);
        }

        if (activeStores.isEmpty()) {
            warnings.add("Aucun STORE actif â€” la migration est bloquee sans magasin de reference");
        }

        return report;
    }

    LocationMigrationResult analyzeLocation(
            StockLocationJpa location,
            List<StockLocationJpa> activeStores,
            Map<String, Integer> storeActivity
    ) {
        LocationType type = location.getType();
        if (type == null) {
            return failed(location, "type null");
        }

        return switch (type) {
            case STORE -> analyzeStore(location);
            case RESERVE -> analyzeDepotSav(location, activeStores, storeActivity, "RESERVE");
            case VEHICLE -> analyzeTransit(location);
            case CUSTOM -> analyzeCustom(location, activeStores, storeActivity);
            case HOME -> analyzeStore(location);
        };
    }

    private LocationMigrationResult analyzeStore(StockLocationJpa location) {
        return new LocationMigrationResult(
                location.getCode(),
                location.getType() != null ? location.getType().name() : "STORE",
                List.of(),
                MigrationDecision.CERTAIN,
                null
        );
    }

    private LocationMigrationResult analyzeCustom(
            StockLocationJpa location,
            List<StockLocationJpa> activeStores,
            Map<String, Integer> storeActivity
    ) {
        if (activeStores.isEmpty()) {
            return new LocationMigrationResult(
                    location.getCode(), "CUSTOM", List.of(),
                    MigrationDecision.FAILED, null
            );
        }

        if (activeStores.size() == 1) {
            StockLocationJpa store = activeStores.get(0);
            ParentCandidate candidate = new ParentCandidate(
                    store.getCode(), 0.6, "STORE unique — CUSTOM peut etre lie");
            return new LocationMigrationResult(
                    location.getCode(), "CUSTOM", List.of(candidate),
                    MigrationDecision.HEURISTIC, null
            );
        }

        List<ParentCandidate> candidates = scoreStores(activeStores, storeActivity);
        return new LocationMigrationResult(
                location.getCode(), "CUSTOM", candidates,
                MigrationDecision.HEURISTIC, null
        );
    }

    private LocationMigrationResult analyzeDepotSav(
            StockLocationJpa location,
            List<StockLocationJpa> activeStores,
            Map<String, Integer> storeActivity,
            String typeLabel
    ) {
        if (activeStores.size() == 1) {
            StockLocationJpa store = activeStores.get(0);
            ParentCandidate candidate = new ParentCandidate(
                    store.getCode(), 0.6, "STORE unique â€” " + typeLabel + " peut etre lie");
            return new LocationMigrationResult(
                    location.getCode(), typeLabel, List.of(candidate),
                    MigrationDecision.HEURISTIC, null
            );
        }

        if (activeStores.size() > 1) {
            List<ParentCandidate> candidates = scoreStores(activeStores, storeActivity);
            return new LocationMigrationResult(
                    location.getCode(), typeLabel, candidates,
                    MigrationDecision.HEURISTIC, null
            );
        }

        return new LocationMigrationResult(
                location.getCode(), typeLabel, List.of(),
                MigrationDecision.HEURISTIC, null
        );
    }

    private LocationMigrationResult analyzeTransit(StockLocationJpa location) {
        return new LocationMigrationResult(
                location.getCode(),
                "TRANSIT",
                List.of(),
                MigrationDecision.CERTAIN,
                null
        );
    }

    private List<ParentCandidate> scoreStores(
            List<StockLocationJpa> stores,
            Map<String, Integer> storeActivity
    ) {
        int effectiveMax = storeActivity.values().stream().max(Integer::compareTo).orElse(1);
        if (effectiveMax == 0) effectiveMax = 1;
        final int maxActivity = effectiveMax;

        return stores.stream()
                .map(store -> {
                    int activity = storeActivity.getOrDefault(store.getCode(), 0);
                    double score = 0.5 + (0.4 * activity / maxActivity);
                    String reason = "score activite " + activity;
                    return new ParentCandidate(store.getCode(), Math.min(score, 0.9), reason);
                })
                .sorted(Comparator.comparingDouble(ParentCandidate::score).reversed())
                .collect(Collectors.toList());
    }

    private Map<String, Integer> computeStoreActivity(List<StockLocationJpa> stores) {
        Map<String, Integer> activity = new LinkedHashMap<>();
        for (StockLocationJpa store : stores) {
            String code = store.getCode();
            int balanceCount = stockBalanceRepo.findByLocationCode(code).size();
            int movementCount = (int) stockMovementRepo.countByFromLocationCodeOrToLocationCode(code);
            activity.put(code, balanceCount + movementCount);
        }
        return activity;
    }

    @Transactional(readOnly = true)
    public MigrationReport runMigration() {
        log.warn("=== StockLocationHierarchyMigrationService is a DIAGNOSTIC tool ===");
        log.warn("=== Write operations (runMigration) are disabled and delegate to runDryRun ===");
        return runDryRun();
    }

    private LocationMigrationResult failed(StockLocationJpa location, String reason) {
        ParentCandidate candidate = new ParentCandidate(null, 0.0, reason);
        return new LocationMigrationResult(
                location.getCode(), location.getType() != null ? location.getType().name() : "UNKNOWN",
                List.of(candidate), MigrationDecision.FAILED, null
        );
    }

    private void warnIfMultiStore(List<StockLocationJpa> activeStores, List<String> warnings) {
        if (activeStores.size() > 1) {
            String codes = activeStores.stream()
                    .map(StockLocationJpa::getCode)
                    .collect(Collectors.joining(", "));
            warnings.add("Stores multiples actifs (" + activeStores.size() + ") : " + codes
                    + " â€” les scores seront relatifs a l'activite");
        }
    }

    private void warnIfNoStore(List<StockLocationJpa> activeStores, List<String> warnings) {
        if (activeStores.isEmpty()) {
            warnings.add("Aucun STORE actif dans le systeme â€” impossibilite d'affecter les RAYON");
        }
    }
}
