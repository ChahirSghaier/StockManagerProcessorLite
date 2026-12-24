package ch.sghaier.mystocky.services.dashboard;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.dto.dashboard.ConstraintDiagnosticDTO;
import ch.sghaier.mystocky.dto.dashboard.OptimizationLineDTO;
import ch.sghaier.mystocky.dto.dashboard.ProfitOptimizationDTO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.math3.optim.MaxIter;
import org.apache.commons.math3.optim.PointValuePair;
import org.apache.commons.math3.optim.linear.LinearConstraint;
import org.apache.commons.math3.optim.linear.LinearConstraintSet;
import org.apache.commons.math3.optim.linear.LinearObjectiveFunction;
import org.apache.commons.math3.optim.linear.NoFeasibleSolutionException;
import org.apache.commons.math3.optim.linear.NonNegativeConstraint;
import org.apache.commons.math3.optim.linear.Relationship;
import org.apache.commons.math3.optim.linear.SimplexSolver;
import org.apache.commons.math3.optim.nonlinear.scalar.GoalType;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Service
@RequiredArgsConstructor
@Slf4j
public class DashboardOptimizationService {

    private static final int SCALE_MONEY = 3;
    private static final double LP_EPSILON = 0.0001d;
    private static final double ACTIVE_CONSTRAINT_SATURATION_PERCENT = 99.0d;

    private final DashboardStockQueryService dashboardStockQueryService;

    public ProfitOptimizationDTO buildProfitOptimization(
            List<ProductJpa> activeProducts,
            Map<String, BigDecimal> demandEstimate,
            Map<String, Double> stockByProductId,
            OptimizationRuntimeSettings runtimeSettings
    ) {
        List<ProductOptimizationInput> candidates = activeProducts.stream()
                .map(product -> toOptimizationInput(product, demandEstimate, stockByProductId, runtimeSettings))
                .filter(Objects::nonNull)
                .toList();

        if (candidates.isEmpty()) {
            return ProfitOptimizationDTO.builder()
                    .demandEstimationMethod("Weighted moving average (50/30/20)")
                    .optimizationModel("Linear program: max sum(marge_i * x_i)")
                    .solverUsed("No candidate")
                    .operationalCapacity(BigDecimal.ZERO)
                    .capacityUsed(BigDecimal.ZERO)
                    .procurementBudget(BigDecimal.ZERO)
                    .budgetUsed(BigDecimal.ZERO)
                    .maxExpectedProfit(BigDecimal.ZERO)
                    .recommendedMix(List.of())
                    .constraintDiagnostics(List.of())
                    .assumptions(List.of("No positive-margin products with stock and estimated demand were found."))
                    .build();
        }

        BigDecimal totalPotentialDemand = candidates.stream()
                .map(ProductOptimizationInput::upperBound)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal operationalCapacity = totalPotentialDemand
                .multiply(BigDecimal.valueOf(runtimeSettings.operationalCapacityFactor()))
                .setScale(SCALE_MONEY, RoundingMode.HALF_UP);

        if (operationalCapacity.compareTo(BigDecimal.ZERO) <= 0) {
            operationalCapacity = totalPotentialDemand;
        }

        BigDecimal totalPotentialCost = candidates.stream()
                .map(candidate -> candidate.upperBound().multiply(candidate.unitCost()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal procurementBudget = totalPotentialCost
                .multiply(BigDecimal.valueOf(runtimeSettings.procurementBudgetFactor()))
                .setScale(SCALE_MONEY, RoundingMode.HALF_UP);

        if (procurementBudget.compareTo(BigDecimal.ZERO) <= 0) {
            procurementBudget = totalPotentialCost.max(BigDecimal.ZERO);
        }

        Map<String, BigDecimal> categoryCaps = computeCategoryCaps(candidates, operationalCapacity, runtimeSettings.categoryCapacityFactor());

        OptimizationPlan plan = solveLinearOptimizationPlan(
                candidates, operationalCapacity, procurementBudget, categoryCaps,
                runtimeSettings.maxOptimizationIterations());

        return ProfitOptimizationDTO.builder()
                .demandEstimationMethod("Weighted moving average (50/30/20) on monthly sales quantities")
                .optimizationModel("Simplex linear program with bounded variables and business constraints")
                .solverUsed(plan.solverUsed())
                .operationalCapacity(scaleMoney(plan.operationalCapacity()))
                .capacityUsed(scaleMoney(plan.capacityUsed()))
                .procurementBudget(scaleMoney(plan.procurementBudget()))
                .budgetUsed(scaleMoney(plan.budgetUsed()))
                .maxExpectedProfit(scaleMoney(plan.maxExpectedProfit()))
                .recommendedMix(plan.recommendedMix())
                .constraintDiagnostics(plan.constraintDiagnostics())
                .assumptions(plan.assumptions())
                .build();
    }

    private ProductOptimizationInput toOptimizationInput(
            ProductJpa product,
            Map<String, BigDecimal> demandEstimate,
            Map<String, Double> stockByProductId,
            OptimizationRuntimeSettings runtimeSettings
    ) {
        if (product == null || product.getId() == null) return null;

        BigDecimal demand = demandEstimate.getOrDefault(product.getId(), BigDecimal.ZERO);
        if (demand.compareTo(BigDecimal.ZERO) <= 0) return null;

        BigDecimal stockQty = BigDecimal.valueOf(stockByProductId.getOrDefault(product.getId(), 0d));
        if (stockQty.compareTo(BigDecimal.ZERO) <= 0) return null;

        BigDecimal salePrice = dashboardStockQueryService.resolveSalePrice(product);
        if (salePrice.compareTo(BigDecimal.ZERO) <= 0) return null;

        BigDecimal unitCost = dashboardStockQueryService.resolveEffectiveUnitCost(product, salePrice);
        BigDecimal unitMargin = salePrice.subtract(unitCost).max(BigDecimal.ZERO);
        if (unitMargin.compareTo(BigDecimal.ZERO) <= 0) return null;

        BigDecimal upperBound = stockQty.min(demand.multiply(BigDecimal.valueOf(runtimeSettings.demandSafetyFactor())));
        if (upperBound.compareTo(BigDecimal.ZERO) <= 0) return null;

        return new ProductOptimizationInput(product, unitMargin, unitCost, stockQty, demand, upperBound,
                normalize(product.getCategorieId()));
    }

    private OptimizationPlan solveLinearOptimizationPlan(
            List<ProductOptimizationInput> candidates, BigDecimal operationalCapacity,
            BigDecimal procurementBudget, Map<String, BigDecimal> categoryCaps,
            int maxOptimizationIterations) {
        try {
            return solveWithSimplex(candidates, operationalCapacity, procurementBudget, categoryCaps, maxOptimizationIterations);
        } catch (NoFeasibleSolutionException ex) {
            log.warn("LP optimization has no feasible solution, fallback to greedy: {}", ex.getMessage());
        } catch (Exception ex) {
            log.warn("LP optimization failed, fallback to greedy", ex);
        }

        return solveWithGreedyFallback(candidates, operationalCapacity, procurementBudget, categoryCaps);
    }

    private OptimizationPlan solveWithSimplex(
            List<ProductOptimizationInput> candidates, BigDecimal operationalCapacity,
            BigDecimal procurementBudget, Map<String, BigDecimal> categoryCaps,
            int maxOptimizationIterations) {
        int n = candidates.size();
        double[] objectiveCoefficients = new double[n];
        for (int i = 0; i < n; i += 1) {
            objectiveCoefficients[i] = candidates.get(i).unitMargin().doubleValue();
        }

        LinearObjectiveFunction objective = new LinearObjectiveFunction(objectiveCoefficients, 0d);
        List<LinearConstraint> constraints = new ArrayList<>();

        for (int i = 0; i < n; i += 1) {
            double[] coeffs = new double[n];
            coeffs[i] = 1d;
            constraints.add(new LinearConstraint(coeffs, Relationship.LEQ, candidates.get(i).upperBound().doubleValue()));
        }

        double[] capacityRow = new double[n];
        for (int i = 0; i < n; i += 1) capacityRow[i] = 1d;
        constraints.add(new LinearConstraint(capacityRow, Relationship.LEQ, operationalCapacity.doubleValue()));

        if (procurementBudget.compareTo(BigDecimal.ZERO) > 0) {
            double[] budgetRow = new double[n];
            for (int i = 0; i < n; i += 1) budgetRow[i] = candidates.get(i).unitCost().doubleValue();
            constraints.add(new LinearConstraint(budgetRow, Relationship.LEQ, procurementBudget.doubleValue()));
        }

        categoryCaps.forEach((categoryId, cap) -> {
            double[] row = new double[n];
            for (int i = 0; i < n; i += 1) {
                if (categoryId.equals(candidates.get(i).categoryId())) row[i] = 1d;
            }
            constraints.add(new LinearConstraint(row, Relationship.LEQ, cap.doubleValue()));
        });

        SimplexSolver solver = new SimplexSolver();
        PointValuePair solution = solver.optimize(
                new MaxIter(maxOptimizationIterations),
                objective,
                new LinearConstraintSet(constraints),
                GoalType.MAXIMIZE,
                new NonNegativeConstraint(true)
        );

        return buildPlanFromSolution(candidates, operationalCapacity, procurementBudget, categoryCaps,
                solution.getPoint(), true);
    }

    private OptimizationPlan solveWithGreedyFallback(
            List<ProductOptimizationInput> candidates, BigDecimal operationalCapacity,
            BigDecimal procurementBudget, Map<String, BigDecimal> categoryCaps) {
        List<ProductOptimizationInput> sortedByMargin = candidates.stream()
                .sorted(Comparator.comparing(ProductOptimizationInput::unitMargin).reversed())
                .toList();

        Map<String, BigDecimal> remainingCategoryCap = new HashMap<>(categoryCaps);
        BigDecimal remainingCapacity = operationalCapacity;
        BigDecimal remainingBudget = procurementBudget;

        double[] quantities = new double[candidates.size()];
        Map<String, Integer> indexById = new HashMap<>();
        for (int i = 0; i < candidates.size(); i += 1) {
            indexById.put(candidates.get(i).product().getId(), i);
        }

        for (ProductOptimizationInput candidate : sortedByMargin) {
            if (remainingCapacity.compareTo(BigDecimal.ZERO) <= 0) break;

            BigDecimal qty = candidate.upperBound().min(remainingCapacity);

            if (procurementBudget.compareTo(BigDecimal.ZERO) > 0 && candidate.unitCost().compareTo(BigDecimal.ZERO) > 0) {
                BigDecimal budgetBound = remainingBudget.divide(candidate.unitCost(), SCALE_MONEY, RoundingMode.DOWN);
                qty = qty.min(budgetBound.max(BigDecimal.ZERO));
            }

            BigDecimal categoryRemaining = remainingCategoryCap.get(candidate.categoryId());
            if (categoryRemaining != null) qty = qty.min(categoryRemaining.max(BigDecimal.ZERO));

            if (qty.compareTo(BigDecimal.valueOf(LP_EPSILON)) <= 0) continue;

            Integer candidateIndex = indexById.get(candidate.product().getId());
            if (candidateIndex == null) continue;
            quantities[candidateIndex] = qty.doubleValue();

            remainingCapacity = remainingCapacity.subtract(qty);
            remainingBudget = remainingBudget.subtract(qty.multiply(candidate.unitCost())).max(BigDecimal.ZERO);
            if (categoryRemaining != null) {
                remainingCategoryCap.put(candidate.categoryId(), categoryRemaining.subtract(qty).max(BigDecimal.ZERO));
            }
        }

        return buildPlanFromSolution(candidates, operationalCapacity, procurementBudget, categoryCaps, quantities, false);
    }

    private OptimizationPlan buildPlanFromSolution(
            List<ProductOptimizationInput> candidates, BigDecimal operationalCapacity,
            BigDecimal procurementBudget, Map<String, BigDecimal> categoryCaps,
            double[] quantities, boolean solvedBySimplex) {
        List<OptimizationLineDTO> recommendedMix = new ArrayList<>();
        BigDecimal capacityUsed = BigDecimal.ZERO;
        BigDecimal budgetUsed = BigDecimal.ZERO;
        BigDecimal totalExpectedProfit = BigDecimal.ZERO;
        Map<String, BigDecimal> usedByCategory = new HashMap<>();

        for (int i = 0; i < candidates.size(); i += 1) {
            ProductOptimizationInput candidate = candidates.get(i);
            BigDecimal qty = BigDecimal.valueOf(quantities[i]).setScale(SCALE_MONEY, RoundingMode.HALF_UP);
            if (qty.compareTo(BigDecimal.valueOf(LP_EPSILON)) <= 0) continue;

            if (qty.compareTo(candidate.upperBound()) > 0) qty = candidate.upperBound();

            BigDecimal expectedProfit = qty.multiply(candidate.unitMargin());
            BigDecimal expectedCost = qty.multiply(candidate.unitCost());

            capacityUsed = capacityUsed.add(qty);
            budgetUsed = budgetUsed.add(expectedCost);
            totalExpectedProfit = totalExpectedProfit.add(expectedProfit);

            if (candidate.categoryId() != null) usedByCategory.merge(candidate.categoryId(), qty, BigDecimal::add);

            recommendedMix.add(OptimizationLineDTO.builder()
                    .produitId(candidate.product().getId())
                    .sku(candidate.product().getSku())
                    .nomProduit(candidate.product().getNom())
                    .unitMargin(scaleMoney(candidate.unitMargin()))
                    .stockDisponible(scaleMoney(candidate.stockQty()))
                    .demandeEstimee(scaleMoney(candidate.demandEstimate()))
                    .quantiteOptimale(scaleMoney(qty))
                    .expectedProfit(scaleMoney(expectedProfit))
                    .build());
        }

        recommendedMix.sort(Comparator.comparing(OptimizationLineDTO::getExpectedProfit,
                Comparator.nullsLast(Comparator.naturalOrder())).reversed());

        String solverUsed = solvedBySimplex ? "Apache Commons Math Simplex" : "Greedy fallback";
        String solverNote = solvedBySimplex
                ? "Solver: Apache Commons Math Simplex (optimal LP solution)."
                : "Solver fallback: greedy by margin due to LP runtime/feasibility issue.";
        String categoryNote = categoryCaps.isEmpty()
                ? "Category diversification constraint disabled (single/no category)."
                : "Category diversification enabled with capped category throughput.";

        List<ConstraintDiagnosticDTO> constraintDiagnostics = buildConstraintDiagnostics(
                capacityUsed, operationalCapacity, budgetUsed, procurementBudget, usedByCategory, categoryCaps);

        List<String> assumptions = List.of(
                "Objective: maximize expected gross profit for next planning cycle.",
                "Constraints: 0 <= x_i <= min(stock_i, safetyFactor * demand_i), and sum(x_i) <= operational capacity.",
                "Budget constraint: sum(cost_i * x_i) <= procurement budget.",
                categoryNote, solverNote);

        return new OptimizationPlan(operationalCapacity, capacityUsed, procurementBudget, budgetUsed,
                totalExpectedProfit, recommendedMix, solverUsed, constraintDiagnostics, assumptions);
    }

    private Map<String, BigDecimal> computeCategoryCaps(
            List<ProductOptimizationInput> candidates, BigDecimal operationalCapacity, double categoryCapacityFactor) {
        Map<String, BigDecimal> categoryDemand = new HashMap<>();
        for (ProductOptimizationInput candidate : candidates) {
            if (candidate.categoryId() == null) continue;
            categoryDemand.merge(candidate.categoryId(), candidate.upperBound(), BigDecimal::add);
        }

        if (categoryDemand.size() <= 1) return Map.of();

        Map<String, BigDecimal> caps = new HashMap<>();
        categoryDemand.forEach((categoryId, categoryUpperBound) -> {
            BigDecimal categoryCap = categoryUpperBound
                    .multiply(BigDecimal.valueOf(categoryCapacityFactor))
                    .setScale(SCALE_MONEY, RoundingMode.HALF_UP);
            if (categoryCap.compareTo(BigDecimal.ZERO) <= 0) categoryCap = categoryUpperBound;
            caps.put(categoryId, categoryCap.min(operationalCapacity));
        });

        return caps;
    }

    private List<ConstraintDiagnosticDTO> buildConstraintDiagnostics(
            BigDecimal capacityUsed, BigDecimal operationalCapacity, BigDecimal budgetUsed,
            BigDecimal procurementBudget, Map<String, BigDecimal> usedByCategory,
            Map<String, BigDecimal> categoryCaps) {
        List<ConstraintDiagnosticDTO> diagnostics = new ArrayList<>();

        diagnostics.add(buildConstraintDiagnostic("Capacite operationnelle", capacityUsed, operationalCapacity));

        if (procurementBudget.compareTo(BigDecimal.ZERO) > 0) {
            diagnostics.add(buildConstraintDiagnostic("Budget achat", budgetUsed, procurementBudget));
        }

        categoryCaps.forEach((categoryId, categoryCap) -> {
            BigDecimal used = usedByCategory.getOrDefault(categoryId, BigDecimal.ZERO);
            diagnostics.add(buildConstraintDiagnostic("Categorie " + categoryId, used, categoryCap));
        });

        return diagnostics;
    }

    private ConstraintDiagnosticDTO buildConstraintDiagnostic(String name, BigDecimal used, BigDecimal limit) {
        BigDecimal safeUsed = used == null ? BigDecimal.ZERO : used.max(BigDecimal.ZERO);
        BigDecimal safeLimit = limit == null ? BigDecimal.ZERO : limit.max(BigDecimal.ZERO);
        BigDecimal slack = safeLimit.subtract(safeUsed);
        if (slack.compareTo(BigDecimal.ZERO) < 0) slack = BigDecimal.ZERO;

        double saturationPercent = safeRatioPercent(safeUsed, safeLimit);
        boolean active = saturationPercent >= ACTIVE_CONSTRAINT_SATURATION_PERCENT
                || slack.compareTo(BigDecimal.valueOf(LP_EPSILON)) <= 0;

        return ConstraintDiagnosticDTO.builder()
                .name(name).used(scaleMoney(safeUsed)).limit(scaleMoney(safeLimit))
                .slack(scaleMoney(slack)).saturationPercent(roundPercent(saturationPercent)).active(active)
                .build();
    }

    private String normalize(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private BigDecimal safeMoney(BigDecimal value) {
        if (value == null || value.compareTo(BigDecimal.ZERO) < 0) return BigDecimal.ZERO;
        return value;
    }

    private double safeRatioPercent(BigDecimal numerator, BigDecimal denominator) {
        if (numerator == null || denominator == null || denominator.compareTo(BigDecimal.ZERO) <= 0) return 0d;
        return numerator.divide(denominator, MathContext.DECIMAL64).multiply(BigDecimal.valueOf(100)).doubleValue();
    }

    private Double roundPercent(double value) {
        if (Double.isNaN(value) || Double.isInfinite(value)) return 0d;
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private BigDecimal scaleMoney(BigDecimal value) {
        if (value == null) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private record ProductOptimizationInput(
            ProductJpa product, BigDecimal unitMargin, BigDecimal unitCost,
            BigDecimal stockQty, BigDecimal demandEstimate, BigDecimal upperBound, String categoryId) {}

    private record OptimizationPlan(
            BigDecimal operationalCapacity, BigDecimal capacityUsed, BigDecimal procurementBudget,
            BigDecimal budgetUsed, BigDecimal maxExpectedProfit, List<OptimizationLineDTO> recommendedMix,
            String solverUsed, List<ConstraintDiagnosticDTO> constraintDiagnostics, List<String> assumptions) {}
}
