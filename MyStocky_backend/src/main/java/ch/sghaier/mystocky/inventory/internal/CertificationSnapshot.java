package ch.sghaier.mystocky.inventory.internal;

import java.time.Instant;

public record CertificationSnapshot(
    Instant timestamp,
    double coverageRatio,
    boolean baselineIsSafe,
    String scoreTrend,
    double scoreStddev,
    double unknownWriteRatio,
    int reconciliationCorrections,
    double driftMaxAbs,
    boolean hardPassed,
    java.util.List<String> hardFailures
) {}
