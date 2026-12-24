package ch.sghaier.mystocky.services.dashboard;

public record OptimizationRuntimeSettings(
    double weightM0, double weightM1, double weightM2, double demandSafetyFactor,
    double operationalCapacityFactor, double procurementBudgetFactor,
    double categoryCapacityFactor, int maxOptimizationIterations
) {}
