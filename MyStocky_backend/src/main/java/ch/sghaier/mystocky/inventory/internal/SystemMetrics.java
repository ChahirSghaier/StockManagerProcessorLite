package ch.sghaier.mystocky.inventory.internal;

public record SystemMetrics(
    boolean baselineExists,
    boolean baselineIsSafe,
    double coverageRatio,
    double coverageDeltaFromBaseline,
    String scoreTrend,
    double scoreStddev,
    double scoreMean,
    double scoreP95,
    double unknownWriteRatio,
    double migrationWriteRatio
) {}
