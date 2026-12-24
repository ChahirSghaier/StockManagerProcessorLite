package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.dto.audit.AuditSummary;
import ch.sghaier.mystocky.dto.audit.DomainUnitAuditReport;
import ch.sghaier.mystocky.dto.audit.HealthStatus;
import ch.sghaier.mystocky.dto.audit.LegacyEntry;
import ch.sghaier.mystocky.dto.audit.MigrationReadiness;
import ch.sghaier.mystocky.dto.audit.UnitAuditClassification;
import ch.sghaier.mystocky.dto.audit.UnitAuditEntry;
import ch.sghaier.mystocky.dto.audit.UnitSourceAudit;
import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.exception.UnknownUnitException;
import ch.sghaier.mystocky.domain.entity.ProductUnitJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class UnitAuditService {

    private final JpaStockBalanceRepository stockBalanceRepo;
    private final JpaStockMovementRepository stockMovementRepo;
    private final JpaProductUnitRepository productUnitRepo;

    @Transactional(readOnly = true)
    public DomainUnitAuditReport runDomainAudit() {
        long start = System.currentTimeMillis();

        UnitSourceAudit balances = auditBalances();
        UnitSourceAudit movements = auditMovements();
        UnitSourceAudit productUnits = auditProductUnits();

        List<UnitSourceAudit> sources = List.of(balances, movements, productUnits);

        long totalAll = sources.stream().mapToLong(s -> s.summary().total()).sum();
        long totalCanonical = sources.stream().mapToLong(s -> s.summary().canonical()).sum();
        long totalNormalizable = sources.stream().mapToLong(s -> s.summary().normalizable()).sum();
        long totalUnknown = sources.stream().mapToLong(s -> s.summary().unknown()).sum();
        long totalAliases = sources.stream().mapToLong(s -> s.summary().aliasesNormalized()).sum();
        double overallCoverage = AuditSummary.computeCoverage(totalCanonical, totalAll);

        Map<String, Long> overallBreakdown = new LinkedHashMap<>();
        for (UnitSourceAudit s : sources) {
            s.summary().breakdownByUnitCode().forEach((k, v) -> overallBreakdown.merge(k, v, Long::sum));
        }

        List<LegacyEntry> allLegacy = sources.stream()
                .flatMap(s -> s.summary().topLegacyValues().stream())
                .sorted(Comparator.comparingLong(LegacyEntry::count).reversed())
                .limit(20)
                .toList();

        List<String> allWarnings = sources.stream()
                .flatMap(s -> s.warnings().stream())
                .toList();

        HealthStatus overallHealth = computeOverallHealth(sources);
        MigrationReadiness readiness = computeReadiness(sources);

        long potentialCollisions = detectProductUnitCollisions(productUnits);

        AuditSummary overallSummary = new AuditSummary(
                totalAll, totalCanonical, totalNormalizable, totalUnknown,
                totalAliases, overallCoverage, allLegacy, overallBreakdown
        );

        log.info("Domain audit: total={} canonical={} normalizable={} unknown={} coverage={}% health={} readiness={} collisions={} duration={}ms",
                totalAll, totalCanonical, totalNormalizable, totalUnknown, overallCoverage,
                overallHealth, readiness, potentialCollisions, System.currentTimeMillis() - start);

        return DomainUnitAuditReport.create(overallSummary, overallHealth, readiness, potentialCollisions, allWarnings, sources);
    }

    private UnitSourceAudit auditBalances() {
        List<StockBalanceJpa> all = stockBalanceRepo.findAll();
        List<UnitAuditEntry> details = new ArrayList<>(all.size());
        Map<String, Long> breakdownByUnitCode = new LinkedHashMap<>();
        List<String> warnings = new ArrayList<>();

        long total = all.size();
        long canonical = total;
        for (StockBalanceJpa entity : all) {
            details.add(new UnitAuditEntry(
                    entity.getProductId(), entity.getLocationCode(), null, null, UnitAuditClassification.CANONICAL
            ));
        }

        double coverage = total > 0 ? 100.0 : 100.0;
        AuditSummary summary = new AuditSummary(total, canonical, 0, 0, 0, coverage, List.of(), breakdownByUnitCode);
        HealthStatus health = HealthStatus.HEALTHY;
        return new UnitSourceAudit("StockBalance", summary, health, warnings, details);
    }

    private UnitSourceAudit auditMovements() {
        List<StockMovementJpa> all = stockMovementRepo.findAll();
        List<UnitAuditEntry> details = new ArrayList<>(all.size());
        long canonical = 0, normalizable = 0, unknown = 0, aliasesNormalized = 0;
        Map<String, Long> legacyValueCount = new LinkedHashMap<>();
        Map<String, Long> breakdownByUnitCode = new LinkedHashMap<>();
        List<String> warnings = new ArrayList<>();

        for (StockMovementJpa entity : all) {
            String unite = entity.getUnite();
            UnitAuditClassification classification;
            String resolvedUnitCode = null;

            try {
                UnitCode code = UnitNormalizer.normalizeToCode(unite);
                resolvedUnitCode = code.name();
                classification = UnitAuditClassification.NORMALIZABLE;
                normalizable++;
                aliasesNormalized++;
                legacyValueCount.merge(unite, 1L, Long::sum);
            } catch (UnknownUnitException e) {
                classification = UnitAuditClassification.UNKNOWN;
                unknown++;
                warnings.add("StockMovement id=" + entity.getId()
                        + " product=" + entity.getProductId()
                        + " unite='" + unite + "'");
            }

            details.add(new UnitAuditEntry(
                    entity.getProductId(), entity.getId(), unite, resolvedUnitCode, classification
            ));
            if (resolvedUnitCode != null) breakdownByUnitCode.merge(resolvedUnitCode, 1L, Long::sum);
        }

        long total = all.size();
        double coverage = AuditSummary.computeCoverage(canonical, total);
        List<LegacyEntry> topLegacy = toTopLegacy(legacyValueCount);
        AuditSummary summary = new AuditSummary(total, canonical, normalizable, unknown, aliasesNormalized, coverage, topLegacy, breakdownByUnitCode);
        HealthStatus health = computeHealth(coverage, unknown);
        return new UnitSourceAudit("StockMovement", summary, health, warnings, details);
    }

    private UnitSourceAudit auditProductUnits() {
        List<ProductUnitJpa> all = productUnitRepo.findAll();
        List<UnitAuditEntry> details = new ArrayList<>(all.size());
        long canonical = 0, normalizable = 0, unknown = 0, aliasesNormalized = 0;
        Map<String, Long> legacyValueCount = new LinkedHashMap<>();
        Map<String, Long> breakdownByUnitCode = new LinkedHashMap<>();
        List<String> warnings = new ArrayList<>();

        for (ProductUnitJpa entity : all) {
            String unitName = entity.getUnitName();
            UnitAuditClassification classification;
            String resolvedUnitCode = null;

            try {
                UnitCode code = UnitNormalizer.normalizeToCode(unitName);
                resolvedUnitCode = code.name();
                classification = UnitAuditClassification.NORMALIZABLE;
                normalizable++;
                aliasesNormalized++;
                legacyValueCount.merge(unitName, 1L, Long::sum);
            } catch (UnknownUnitException e) {
                classification = UnitAuditClassification.UNKNOWN;
                unknown++;
                warnings.add("ProductUnit id=" + entity.getId()
                        + " product=" + entity.getProductId()
                        + " unitName='" + unitName + "'");
            }

            details.add(new UnitAuditEntry(
                    entity.getProductId(), String.valueOf(entity.getId()), unitName, resolvedUnitCode, classification
            ));
            if (resolvedUnitCode != null) breakdownByUnitCode.merge(resolvedUnitCode, 1L, Long::sum);
        }

        long total = all.size();
        double coverage = AuditSummary.computeCoverage(canonical, total);
        List<LegacyEntry> topLegacy = toTopLegacy(legacyValueCount);
        AuditSummary summary = new AuditSummary(total, canonical, normalizable, unknown, aliasesNormalized, coverage, topLegacy, breakdownByUnitCode);
        HealthStatus health = computeHealth(coverage, unknown);
        return new UnitSourceAudit("ProductUnit", summary, health, warnings, details);
    }

    long detectProductUnitCollisions(UnitSourceAudit productUnitAudit) {
        List<ProductUnitJpa> all = productUnitRepo.findAll();
        Map<String, Map<String, List<String>>> byProduct = new HashMap<>();

        for (ProductUnitJpa pu : all) {
            String pid = pu.getProductId();
            String unitName = pu.getUnitName();
            try {
                String normalized = UnitNormalizer.normalizeToCode(unitName).name();
                byProduct.computeIfAbsent(pid, k -> new HashMap<>())
                        .computeIfAbsent(normalized, k -> new ArrayList<>())
                        .add(unitName);
            } catch (UnknownUnitException ignored) {
            }
        }

        long collisions = 0;
        for (var productEntry : byProduct.entrySet()) {
            for (var unitEntry : productEntry.getValue().entrySet()) {
                if (unitEntry.getValue().size() > 1) {
                    collisions++;
                }
            }
        }
        return collisions;
    }

    private static List<LegacyEntry> toTopLegacy(Map<String, Long> legacyValueCount) {
        return legacyValueCount.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .limit(20)
                .map(e -> {
                    String normalized;
                    try { normalized = UnitNormalizer.normalizeToCode(e.getKey()).name(); }
                    catch (Exception ex) { normalized = "UNKNOWN"; }
                    return new LegacyEntry(e.getKey(), normalized, e.getValue());
                })
                .toList();
    }

    private static HealthStatus computeOverallHealth(List<UnitSourceAudit> sources) {
        boolean anyCritical = sources.stream().anyMatch(s -> s.health() == HealthStatus.CRITICAL);
        boolean allHealthy = sources.stream().allMatch(s -> s.health() == HealthStatus.HEALTHY);
        if (anyCritical) return HealthStatus.CRITICAL;
        if (allHealthy) return HealthStatus.HEALTHY;
        return HealthStatus.WARNING;
    }

    private static MigrationReadiness computeReadiness(List<UnitSourceAudit> sources) {
        boolean anyCritical = sources.stream().anyMatch(s -> s.health() == HealthStatus.CRITICAL);
        boolean allHealthy = sources.stream().allMatch(s -> s.health() == HealthStatus.HEALTHY);
        if (allHealthy) return MigrationReadiness.READY;
        if (anyCritical) return MigrationReadiness.BLOCKED;
        return MigrationReadiness.PARTIAL;
    }

    private static HealthStatus computeHealth(double coverage, long unknown) {
        if (unknown > 0) return HealthStatus.CRITICAL;
        if (coverage >= 99.9) return HealthStatus.HEALTHY;
        if (coverage >= 95.0) return HealthStatus.WARNING;
        return HealthStatus.CRITICAL;
    }
}
