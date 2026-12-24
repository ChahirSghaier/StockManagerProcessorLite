package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.MutationCoverageIndex.CoverageReport;
import ch.sghaier.mystocky.inventory.internal.SafetyGate.Evaluation;
import ch.sghaier.mystocky.inventory.internal.ScoreTimeSeries.RollingStats;
import ch.sghaier.mystocky.inventory.internal.WriteBaselineSnapshotService.BaselineComparison;
import ch.sghaier.mystocky.inventory.internal.WriteBaselineSnapshotService.BaselineSnapshot;
import ch.sghaier.mystocky.inventory.internal.WritePathCategory;
import ch.sghaier.mystocky.inventory.internal.WriteContext;
import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

@Component
@RequiredArgsConstructor
@Slf4j
public class WritePolicyStateMachine {

    @Value("${inventory.write.enforcement.tier:SHADOW}")
    private String maxAllowedTier;

    @Value("${inventory.write.enforcement.allow-migration:true}")
    private boolean allowMigration;

    private final SafetyGate safetyGate;
    private final CooldownController cooldownController;
    private final MutationCoverageIndex coverageIndex;
    private final ScoreTimeSeries scoreTimeSeries;
    private final WriteBaselineSnapshotService baselineService;
    private final StockMutationTraceGraph traceGraph;

    private final AtomicReference<StateMachineState> currentState =
        new AtomicReference<>(StateMachineState.SHADOW);

    private final AtomicInteger consecutiveUpgradePasses = new AtomicInteger(0);

    @Getter
    private volatile Instant lastTransitionTime = Instant.now();

    @Getter
    private volatile String lastTransitionReason = "initial";

    @Getter
    private volatile Evaluation lastGateEvaluation = null;

    private final CopyOnWriteArrayList<Instant> blockDecisionTimes = new CopyOnWriteArrayList<>();
    private final AtomicInteger circuitBreakerTrips = new AtomicInteger(0);
    private volatile Instant lastCircuitBreakerTrip = null;

    private static final long BLOCK_WINDOW_SECONDS = 60;
    private static final int BLOCK_THRESHOLD = 3;
    private static final int BREAKER_COOLDOWN_MINUTES = 5;
    private static final int BREAKER_BACKOFF_MINUTES = 10;
    private static final long BREAKER_BACKOFF_WINDOW_MINUTES = 30;

    public StateMachineState getCurrentState() {
        return currentState.get();
    }

    public boolean isEnforcementActive() {
        StateMachineState s = currentState.get();
        return s == StateMachineState.GATED || s == StateMachineState.ENFORCED;
    }

    @PostConstruct
    void init() {
        if ("GATED".equalsIgnoreCase(maxAllowedTier)) {
            log.info("[STATE_MACHINE] maxAllowedTier=GATED, starting upgrade evaluation");
        } else if ("ENFORCED".equalsIgnoreCase(maxAllowedTier)) {
            log.info("[STATE_MACHINE] maxAllowedTier=ENFORCED, will evaluate upgrades progressively");
        } else {
            log.info("[STATE_MACHINE] maxAllowedTier=SHADOW, staying in observation mode");
        }
    }

    @Scheduled(fixedDelay = 30000)
    public void scheduledEvaluation() {
        try {
            evaluateTransitions();
        } catch (Exception e) {
            log.error("[STATE_MACHINE] evaluation failed: {}", e.getMessage(), e);
        }
    }

    public synchronized void evaluateTransitions() {
        SystemMetrics metrics = collectMetrics();
        Evaluation gateEval = safetyGate.evaluate(metrics);
        lastGateEvaluation = gateEval;

        StateMachineState current = currentState.get();
        boolean gatePassed = gateEval.passed();

        switch (current) {
            case SHADOW -> handleShadowState(metrics);
            case GATED -> handleGatedState(metrics, gatePassed);
            case ENFORCED -> handleEnforcedState(metrics, gatePassed);
        }
    }

    public PolicyDecision decide(WritePathCategory category, WriteContext context) {
        if (category == WritePathCategory.COMMAND_WRITE) return allow(category);
        if (context == WriteContext.MIGRATION && allowMigration) return allow(category);
        if (context == WriteContext.REBUILD) return allow(category);
        if (category == WritePathCategory.UNKNOWN_WRITE) return warn(category, "UNKNOWN_WRITE never blocked");

        StateMachineState state = currentState.get();

        if (state == StateMachineState.GATED || state == StateMachineState.ENFORCED) {
            if (checkCriticalDowngradeCondition()) {
                evaluateTransitions();
                state = currentState.get();
            }
        }

        PolicyAction action = switch (state) {
            case SHADOW -> shadowAction(category);
            case GATED -> gatedAction(category);
            case ENFORCED -> enforcedAction(category);
        };

        if (action == PolicyAction.BLOCK && (state == StateMachineState.GATED || state == StateMachineState.ENFORCED)) {
            recordBlockDecision();
        }

        return new PolicyDecision(action, category, state, gateResult(), reasonFor(action, category),
            System.currentTimeMillis());
    }

    private PolicyAction shadowAction(WritePathCategory category) {
        return switch (category) {
            case FORBIDDEN_WRITE, UNKNOWN_WRITE, LEGACY_WRITE -> PolicyAction.WARN;
            default -> PolicyAction.ALLOW;
        };
    }

    private PolicyAction gatedAction(WritePathCategory category) {
        return switch (category) {
            case FORBIDDEN_WRITE -> PolicyAction.BLOCK;
            case LEGACY_WRITE -> PolicyAction.WARN;
            default -> PolicyAction.ALLOW;
        };
    }

    private PolicyAction enforcedAction(WritePathCategory category) {
        return switch (category) {
            case FORBIDDEN_WRITE -> PolicyAction.BLOCK;
            case LEGACY_WRITE -> PolicyAction.WARN;
            default -> PolicyAction.ALLOW;
        };
    }

    private PolicyDecision allow(WritePathCategory category) {
        return new PolicyDecision(PolicyAction.ALLOW, category, currentState.get(), gateResult(), "normal",
            System.currentTimeMillis());
    }

    private PolicyDecision warn(WritePathCategory category, String reason) {
        return new PolicyDecision(PolicyAction.WARN, category, currentState.get(), gateResult(), reason,
            System.currentTimeMillis());
    }

    private SafetyGate.GateResult gateResult() {
        Evaluation e = lastGateEvaluation;
        return e != null ? e.result() : null;
    }

    private String reasonFor(PolicyAction action, WritePathCategory category) {
        if (action == PolicyAction.ALLOW && category == WritePathCategory.COMMAND_WRITE) return "COMMAND always allowed";
        if (action == PolicyAction.ALLOW && category == WritePathCategory.MIGRATION_WRITE) return "MIGRATION context allowed";
        if (action == PolicyAction.WARN && category == WritePathCategory.UNKNOWN_WRITE) return "E4: UNKNOWN never blocked";
        if (action == PolicyAction.BLOCK) return "BLOCK: " + category + " in state " + currentState.get();
        return "normal";
    }

    private boolean checkCriticalDowngradeCondition() {
        CoverageReport coverage = coverageIndex.compute();
        RollingStats stats = scoreTimeSeries.computeStats(30);
        StateMachineState state = currentState.get();
        if (state == StateMachineState.ENFORCED) {
            return coverage.coverageRatio() < 0.95 || "degrading".equals(stats.trend());
        }
        if (state == StateMachineState.GATED) {
            return coverage.coverageRatio() < 0.90;
        }
        return false;
    }

    private void recordBlockDecision() {
        Instant now = Instant.now();
        blockDecisionTimes.add(now);
        blockDecisionTimes.removeIf(t -> t.isBefore(now.minusSeconds(BLOCK_WINDOW_SECONDS)));

        if (blockDecisionTimes.size() >= BLOCK_THRESHOLD) {
            int backoffMinutes;
            if (lastCircuitBreakerTrip != null
                && now.isBefore(lastCircuitBreakerTrip.plusSeconds(BREAKER_BACKOFF_WINDOW_MINUTES * 60))) {
                backoffMinutes = BREAKER_BACKOFF_MINUTES;
            } else {
                backoffMinutes = BREAKER_COOLDOWN_MINUTES;
            }

            circuitBreakerTrips.incrementAndGet();
            lastCircuitBreakerTrip = now;
            blockDecisionTimes.clear();

            transitionTo(StateMachineState.SHADOW,
                "CIRCUIT_BREAKER: " + BLOCK_THRESHOLD + "+ BLOCKs in " + BLOCK_WINDOW_SECONDS + "s");
            cooldownController.startCooldown(StateMachineState.SHADOW, backoffMinutes);
            log.warn("[STATE_MACHINE] CIRCUIT_BREAKER tripped ({}), SHADOW cooldown={}min",
                circuitBreakerTrips.get(), backoffMinutes);
        }
    }

    public Map<String, Object> getStateDetail() {
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("currentState", currentState.get().name());
        detail.put("lastTransitionTime", lastTransitionTime.toString());
        detail.put("lastTransitionReason", lastTransitionReason);
        detail.put("consecutiveUpgradePasses", consecutiveUpgradePasses.get());
        detail.put("maxAllowedTier", maxAllowedTier);
        detail.put("cooldowns", cooldownController.getActiveCooldowns());
        Evaluation eval = lastGateEvaluation;
        if (eval != null) {
            detail.put("gateResult", eval.result().name());
            detail.put("gateHardFailures", eval.hardFailures());
            detail.put("gateSoftWarnings", eval.softWarnings().stream()
                .map(w -> w.rule() + ": " + w.message())
                .toList());
        }
        detail.put("blockDecisionsInWindow", blockDecisionTimes.size());
        detail.put("circuitBreakerTrips", circuitBreakerTrips.get());
        detail.put("lastCircuitBreakerTrip",
            lastCircuitBreakerTrip != null ? lastCircuitBreakerTrip.toString() : null);
        return detail;
    }

    private void handleShadowState(SystemMetrics metrics) {
        if (!canUpgradeTo("GATED")) return;
        if (cooldownController.isInCooldown(StateMachineState.SHADOW)) return;

        if (metrics.baselineExists()
            && metrics.baselineIsSafe()
            && metrics.coverageRatio() >= 0.95
            && !"degrading".equals(metrics.scoreTrend())) {

            transitionTo(StateMachineState.GATED, "SHADOW→GATED: conditions met");
            consecutiveUpgradePasses.set(0);
        }
    }

    private void handleGatedState(SystemMetrics metrics, boolean gatePassed) {
        if (!gatePassed || metrics.coverageRatio() < 0.90 || !metrics.baselineIsSafe()) {
            transitionTo(StateMachineState.SHADOW, "GATED→SHADOW: gate failed or coverage < 0.90");
            cooldownController.startCooldown(StateMachineState.SHADOW, 10);
            return;
        }

        if (!canUpgradeTo("ENFORCED")) return;
        if (cooldownController.isInCooldown(StateMachineState.GATED)) return;
        if (cooldownController.isInCooldown(StateMachineState.ENFORCED)) return;

        if (metrics.coverageRatio() >= 0.97
            && "stable".equals(metrics.scoreTrend())
            && metrics.unknownWriteRatio() < 0.01
            && metrics.migrationWriteRatio() < 0.10
            && metrics.baselineIsSafe()
            && metrics.baselineExists()) {

            int passes = consecutiveUpgradePasses.incrementAndGet();
            if (passes >= 2) {
                transitionTo(StateMachineState.ENFORCED, "GATED→ENFORCED: 2 consecutive passes");
                consecutiveUpgradePasses.set(0);
            } else {
                log.debug("[STATE_MACHINE] GATED→ENFORCED: pass 1/2, need one more stable cycle");
            }
        } else {
            consecutiveUpgradePasses.set(0);
        }
    }

    private void handleEnforcedState(SystemMetrics metrics, boolean gatePassed) {
        if (!gatePassed
            || metrics.coverageRatio() < 0.95
            || "degrading".equals(metrics.scoreTrend())
            || metrics.unknownWriteRatio() >= 0.02) {

            transitionTo(StateMachineState.GATED, "ENFORCED→GATED: gate or stability condition failed");
            cooldownController.startCooldown(StateMachineState.GATED, 15);
            cooldownController.startCooldown(StateMachineState.ENFORCED, 30);
            consecutiveUpgradePasses.set(0);
        }
    }

    private void transitionTo(StateMachineState newState, String reason) {
        StateMachineState old = currentState.getAndSet(newState);
        lastTransitionTime = Instant.now();
        lastTransitionReason = reason;
        log.warn("[STATE_MACHINE] {} → {}: {}", old, newState, reason);
    }

    private boolean canUpgradeTo(String targetTier) {
        if ("GATED".equalsIgnoreCase(maxAllowedTier) && "ENFORCED".equals(targetTier)) return false;
        if ("SHADOW".equalsIgnoreCase(maxAllowedTier)) return false;
        return true;
    }

    private SystemMetrics collectMetrics() {
        CoverageReport coverage = coverageIndex.compute();
        RollingStats stats = scoreTimeSeries.computeStats(100);
        BaselineSnapshot baseline = baselineService.getBaseline();
        BaselineComparison comparison = baselineService.hasBaseline() ? baselineService.compare() : null;

        List<StockMutationTraceGraph.WriteTrace> recent = traceGraph.getRecentTraces(1000);
        long unknownCount = recent.stream()
            .filter(t -> t.category() == WritePathCategory.UNKNOWN_WRITE)
            .count();
        long migrationCount = recent.stream()
            .filter(t -> t.context() == WriteContext.MIGRATION)
            .count();
        long totalCount = Math.max(recent.size(), 1);

        double coverageDelta = 0.0;
        if (baseline != null) {
            coverageDelta = Math.abs(coverage.coverageRatio() - baseline.coverageRatio());
        }

        return new SystemMetrics(
            baselineService.hasBaseline(),
            comparison != null && comparison.isSafe(),
            coverage.coverageRatio(),
            coverageDelta,
            stats.trend() != null ? stats.trend() : "unknown",
            stats.stddev(),
            stats.mean(),
            stats.p95(),
            (double) unknownCount / totalCount,
            (double) migrationCount / totalCount
        );
    }


}
