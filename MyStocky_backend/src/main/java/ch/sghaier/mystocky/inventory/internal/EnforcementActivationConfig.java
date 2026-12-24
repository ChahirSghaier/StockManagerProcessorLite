package ch.sghaier.mystocky.inventory.internal;

import ch.sghaier.mystocky.inventory.internal.MutationCoverageIndex.CoverageReport;
import ch.sghaier.mystocky.inventory.internal.ScoreTimeSeries.RollingStats;
import ch.sghaier.mystocky.inventory.internal.WriteBaselineSnapshotService.BaselineComparison;
import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

@Component
@RequiredArgsConstructor
@Slf4j
public class EnforcementActivationConfig {

    @Value("${inventory.write.enforcement.allow-migration:true}")
    private boolean allowMigration;

    private final MutationCoverageIndex coverageIndex;
    private final ScoreTimeSeries scoreTimeSeries;
    private final WriteBaselineSnapshotService baselineService;
    private final WritePolicyStateMachine stateMachine;

    private final ConcurrentHashMap<WritePathCategory, CategoryActivationState> states = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<WritePathCategory, Instant> cooldowns = new ConcurrentHashMap<>();

    private final CopyOnWriteArrayList<Instant> blockIncidents = new CopyOnWriteArrayList<>();

    private volatile boolean emergencyFreeze = false;

    @Getter
    private volatile int rollbackLevel = 0;

    private static final long LOCAL_COOLDOWN_MINUTES = 30;
    private static final long GLOBAL_COOLDOWN_MINUTES = 5;
    private static final long GLOBAL_WINDOW_MINUTES = 10;
    private static final int GLOBAL_INCIDENT_THRESHOLD = 3;

    @PostConstruct
    void init() {
        for (WritePathCategory cat : WritePathCategory.values()) {
            states.put(cat, CategoryActivationState.DISABLED);
        }
        log.info("[ENFORCEMENT_CFG] Initialized with all categories DISABLED");
    }

    public boolean isEnforcementActive(PolicyDecision decision) {
        if (emergencyFreeze) return false;
        if (rollbackLevel >= 2) return false;

        WritePathCategory cat = decision.category();
        StateMachineState currentState = decision.state();
        CategoryActivationState activationState = states.getOrDefault(cat, CategoryActivationState.DISABLED);

        if (activationState == CategoryActivationState.DISABLED ||
            activationState == CategoryActivationState.ROLLED_BACK) {
            if (isInCooldown(cat)) {
                return false;
            }
            maybeReEnableAfterCooldown(cat, activationState);
            return false;
        }

        if (activationState == CategoryActivationState.ENFORCED_PENDING) {
            if (canPromote(cat, currentState)) {
                states.put(cat, CategoryActivationState.ENFORCED_ACTIVE);
                log.warn("[ENFORCEMENT_CFG] Promoted {} to ENFORCED_ACTIVE", cat);
                return true;
            }
            return false;
        }

        if (activationState == CategoryActivationState.ENFORCED_ACTIVE) {
            if (shouldAutoRollback(cat, currentState)) {
                rollbackCategory(cat, "auto-rollback: gating conditions lost");
                return false;
            }
            return true;
        }

        return false;
    }

    public ActivationResult requestActivation(WritePathCategory category) {
        if (emergencyFreeze) {
            return ActivationResult.fail(category, states.get(category), "emergency freeze active");
        }
        if (rollbackLevel >= 2) {
            return ActivationResult.fail(category, states.get(category), "global rollback active");
        }

        CategoryActivationState prev = states.getOrDefault(category, CategoryActivationState.DISABLED);
        if (prev == CategoryActivationState.ENFORCED_ACTIVE || prev == CategoryActivationState.ENFORCED_PENDING) {
            return ActivationResult.fail(category, prev, "already active or pending");
        }

        if (isInCooldown(category)) {
            return ActivationResult.fail(category, prev, "in cooldown, remaining: " +
                Duration.between(Instant.now(), cooldowns.get(category)).getSeconds() + "s");
        }

        states.put(category, CategoryActivationState.ENFORCED_PENDING);
        log.warn("[ENFORCEMENT_CFG] Activation requested for {}, state=PENDING", category);
        return ActivationResult.ok(category, prev, CategoryActivationState.ENFORCED_PENDING,
            "activation requested, pending metric validation");
    }

    public ActivationResult requestDeactivation(WritePathCategory category) {
        CategoryActivationState prev = states.getOrDefault(category, CategoryActivationState.DISABLED);
        states.put(category, CategoryActivationState.DISABLED);
        cooldowns.remove(category);
        log.warn("[ENFORCEMENT_CFG] Deactivated enforcement for {}", category);
        return ActivationResult.ok(category, prev, CategoryActivationState.DISABLED, "deactivated");
    }

    public ActivationResult requestRollback(WritePathCategory category) {
        CategoryActivationState prev = states.getOrDefault(category, CategoryActivationState.DISABLED);
        rollbackCategory(category, "manual rollback requested");
        return ActivationResult.ok(category, prev, CategoryActivationState.ROLLED_BACK, "rolled back");
    }

    public void recordBlockIncident() {
        Instant now = Instant.now();
        blockIncidents.add(now);
        blockIncidents.removeIf(t -> t.isBefore(now.minusSeconds(GLOBAL_WINDOW_MINUTES * 60)));

        int incidentsInWindow = blockIncidents.size();
        if (incidentsInWindow >= GLOBAL_INCIDENT_THRESHOLD) {
            log.error("[ENFORCEMENT_CFG] {} incidents in {}min window — triggering global rollback",
                incidentsInWindow, GLOBAL_WINDOW_MINUTES);
            globalRollback();
        }
    }

    public void emergencyFreeze() {
        emergencyFreeze = true;
        rollbackLevel = 3;
        for (WritePathCategory cat : WritePathCategory.values()) {
            states.put(cat, CategoryActivationState.DISABLED);
            cooldowns.put(cat, Instant.now().plus(Duration.ofHours(1)));
        }
        log.error("[ENFORCEMENT_CFG] EMERGENCY FREEZE activated — all enforcement disabled");
    }

    public ActivationResult emergencyRecover() {
        if (!emergencyFreeze) {
            return ActivationResult.fail(null, null, "not in emergency freeze");
        }
        emergencyFreeze = false;
        rollbackLevel = 0;
        cooldowns.clear();
        for (WritePathCategory cat : WritePathCategory.values()) {
            states.put(cat, CategoryActivationState.DISABLED);
        }
        blockIncidents.clear();
        log.warn("[ENFORCEMENT_CFG] Emergency freeze recovered — all categories DISABLED");
        return ActivationResult.ok(null, null, CategoryActivationState.DISABLED, "emergency recovered");
    }

    @Scheduled(fixedDelay = 30000)
    public void checkPromotions() {
        if (emergencyFreeze || rollbackLevel >= 2) return;

        for (WritePathCategory cat : WritePathCategory.values()) {
            CategoryActivationState state = states.getOrDefault(cat, CategoryActivationState.DISABLED);
            if (state == CategoryActivationState.ENFORCED_PENDING) {
                StateMachineState smState = resolveSmState();
                if (canPromote(cat, smState)) {
                    states.put(cat, CategoryActivationState.ENFORCED_ACTIVE);
                    log.warn("[ENFORCEMENT_CFG] Auto-promoted {} to ENFORCED_ACTIVE", cat);
                }
            }
            if (state == CategoryActivationState.ENFORCED_ACTIVE) {
                if (shouldAutoRollback(cat, resolveSmState())) {
                    rollbackCategory(cat, "auto-rollback: gating conditions lost");
                }
            }
        }
    }

    public Map<String, Object> getStatus() {
        Map<String, Object> status = new LinkedHashMap<>();
        Map<String, String> categoryStates = new LinkedHashMap<>();
        for (WritePathCategory cat : WritePathCategory.values()) {
            String cooldownInfo = "";
            if (isInCooldown(cat)) {
                long secs = Duration.between(Instant.now(), cooldowns.get(cat)).getSeconds();
                cooldownInfo = " (cooldown " + secs + "s)";
            }
            categoryStates.put(cat.name(), states.getOrDefault(cat, CategoryActivationState.DISABLED).name() + cooldownInfo);
        }
        status.put("categoryStates", categoryStates);
        status.put("emergencyFreeze", emergencyFreeze);
        status.put("rollbackLevel", rollbackLevel);
        status.put("blockIncidentsInWindow", blockIncidents.size());
        return status;
    }

    private boolean canPromote(WritePathCategory cat, StateMachineState currentState) {
        if (currentState == StateMachineState.SHADOW) return false;

        return switch (cat) {
            case FORBIDDEN_WRITE -> true;
            case MIGRATION_WRITE -> allowMigration;
            case LEGACY_WRITE -> checkGatingThresholds(0.98, true, false);
            case COMMAND_WRITE -> checkGatingThresholds(0.99, true, true);
            case UNKNOWN_WRITE -> false;
        };
    }

    private boolean shouldAutoRollback(WritePathCategory cat, StateMachineState currentState) {
        if (currentState == StateMachineState.SHADOW) return true;

        return switch (cat) {
            case FORBIDDEN_WRITE -> false;
            case MIGRATION_WRITE -> !allowMigration;
            case LEGACY_WRITE -> !checkGatingThresholds(0.95, false, false);
            case COMMAND_WRITE -> !checkGatingThresholds(0.97, true, true);
            case UNKNOWN_WRITE -> true;
        };
    }

    private boolean checkGatingThresholds(double minCoverage, boolean requireStableTrend, boolean requireLowUnknown) {
        try {
            CoverageReport coverage = coverageIndex.compute();
            RollingStats stats = scoreTimeSeries.computeStats(100);
            boolean baselineSafe = baselineService.hasBaseline() && baselineService.compare().isSafe();

            if (coverage.coverageRatio() < minCoverage) return false;
            if (!baselineSafe) return false;
            if (requireStableTrend && !"stable".equals(stats.trend())) return false;

            if (requireLowUnknown) {
                // unknownWriteRatio check requires traceGraph, skip in config for now
            }

            return true;
        } catch (Exception e) {
            log.warn("[ENFORCEMENT_CFG] Gating check failed: {}", e.getMessage());
            return false;
        }
    }

    private void rollbackCategory(WritePathCategory cat, String reason) {
        states.put(cat, CategoryActivationState.ROLLED_BACK);
        cooldowns.put(cat, Instant.now().plus(Duration.ofMinutes(LOCAL_COOLDOWN_MINUTES)));
        rollbackLevel = Math.max(rollbackLevel, 1);
        log.warn("[ENFORCEMENT_CFG] Rolled back {}: {} (cooldown {}min)", cat, reason, LOCAL_COOLDOWN_MINUTES);
    }

    private void globalRollback() {
        rollbackLevel = 2;
        for (WritePathCategory cat : WritePathCategory.values()) {
            states.put(cat, CategoryActivationState.DISABLED);
            cooldowns.put(cat, Instant.now().plus(Duration.ofMinutes(GLOBAL_COOLDOWN_MINUTES)));
        }
        log.error("[ENFORCEMENT_CFG] GLOBAL rollback — all categories DISABLED for {}min", GLOBAL_COOLDOWN_MINUTES);
    }

    private void maybeReEnableAfterCooldown(WritePathCategory cat, CategoryActivationState currentState) {
        if (currentState == CategoryActivationState.ROLLED_BACK && !isInCooldown(cat)) {
            if (states.get(cat) == CategoryActivationState.ROLLED_BACK) {
                states.put(cat, CategoryActivationState.DISABLED);
                log.info("[ENFORCEMENT_CFG] Cooldown expired for {}, reset to DISABLED", cat);
            }
        }
    }

    private boolean isInCooldown(WritePathCategory cat) {
        Instant expiry = cooldowns.get(cat);
        if (expiry == null) return false;
        if (Instant.now().isBefore(expiry)) return true;
        cooldowns.remove(cat);
        return false;
    }

    private StateMachineState resolveSmState() {
        return stateMachine.getCurrentState();
    }
}
