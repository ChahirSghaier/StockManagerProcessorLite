package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.dashboard.TopSellingProductDTO;
import ch.sghaier.mystocky.dto.stock.DeadStockDTO;
import ch.sghaier.mystocky.dto.stock.ProductRotationDTO;
import ch.sghaier.mystocky.services.pricing.VatService;
import ch.sghaier.mystocky.domain.entity.ProductDailySalesFactJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductPricingJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductDailySalesFactRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductPricingRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import ch.sghaier.mystocky.dto.stock.AbcAnalysisResponse;
import ch.sghaier.mystocky.dto.stock.AbcItemDTO;
import ch.sghaier.mystocky.dto.stock.AbcSummaryDTO;
import ch.sghaier.mystocky.dto.stock.ProductHealthScoreDTO;
import ch.sghaier.mystocky.dto.stock.ProductProfitabilityDTO;
import ch.sghaier.mystocky.dto.stock.RecommendationDTO;
import ch.sghaier.mystocky.dto.stock.RecommendationResponse;
import ch.sghaier.mystocky.dto.stock.RecommendationSummary;

@Service
@Transactional(readOnly = true)
public class ProductAnalyticsQueryService {

    private static final int SCALE = 3;

    private final JpaProductDailySalesFactRepository productSalesFactRepo;
    private final JpaProductRepository productRepo;
    private final JpaStockBalanceRepository stockBalanceRepo;
    private final JpaProductPricingRepository pricingRepo;
    private final VatService vatService;
    private final RecommendationEngine recommendationEngine;

    public ProductAnalyticsQueryService(
            JpaProductDailySalesFactRepository productSalesFactRepo,
            JpaProductRepository productRepo,
            JpaStockBalanceRepository stockBalanceRepo,
            JpaProductPricingRepository pricingRepo,
            VatService vatService,
            RecommendationEngine recommendationEngine
    ) {
        this.productSalesFactRepo = productSalesFactRepo;
        this.productRepo = productRepo;
        this.stockBalanceRepo = stockBalanceRepo;
        this.pricingRepo = pricingRepo;
        this.vatService = vatService;
        this.recommendationEngine = recommendationEngine;
    }

    public boolean hasProductSalesFacts() {
        return productSalesFactRepo.count() > 0;
    }

    public List<TopSellingProductDTO> getTopSelling(int limit, int days) {
        int safeLimit = Math.max(1, Math.min(limit, 100));
        LocalDate from = LocalDate.now().minusDays(Math.max(1, Math.min(days, 365)));

        List<Object[]> rows = productSalesFactRepo.aggregateTopSelling(from);

        Map<String, ProductJpa> productById = productRepo.findAll().stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

        return rows.stream()
                .limit(safeLimit)
                .map(row -> {
                    String productId = (String) row[0];
                    double qtySold = row[1] != null ? ((Number) row[1]).doubleValue() : 0.0;
                    double revenueTtc = row[2] != null ? ((Number) row[2]).doubleValue() : 0.0;
                    ProductJpa product = productById.get(productId);
                    return TopSellingProductDTO.builder()
                            .productId(productId)
                            .productName(product != null ? product.getNom() : "")
                            .sku(product != null ? product.getSku() : "")
                            .salesCount(Math.round(qtySold))
                            .totalRevenue(BigDecimal.valueOf(revenueTtc).setScale(SCALE, RoundingMode.HALF_UP))
                            .build();
                })
                .toList();
    }

    public List<Object[]> getTopSellingRaw(int limit, int days) {
        LocalDate from = LocalDate.now().minusDays(Math.max(1, Math.min(days, 365)));
        return productSalesFactRepo.aggregateTopSelling(from).stream()
                .limit(Math.max(1, Math.min(limit, 100)))
                .toList();
    }

    public List<Object[]> getTopCategories(int days) {
        LocalDate from = LocalDate.now().minusDays(Math.max(1, Math.min(days, 365)));
        return productSalesFactRepo.aggregateByCategory(from);
    }

    private Map<String, Double> buildStockByProduct(Map<String, ProductJpa> productById) {
        List<Object[]> rows = stockBalanceRepo.aggregateStockByLocationKey();
        Map<String, Double> result = new HashMap<>();
        for (Object[] row : rows) {
            String pid = (String) row[0];
            double qty = row[3] != null ? ((Number) row[3]).doubleValue() : 0.0;
            result.merge(pid, qty, Double::sum);
        }
        return result;
    }

    public List<ProductRotationDTO> getProductRotation(int days, int limit) {
        LocalDate now = LocalDate.now();
        int periodDays = Math.max(1, Math.min(days, 365));
        LocalDate from = now.minusDays(periodDays);
        int safeLimit = Math.max(1, Math.min(limit, 500));

        Map<String, ProductJpa> productById = productRepo.findAll().stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

        Map<String, Double> stockByProduct = buildStockByProduct(productById);

        Map<String, ProductPricingJpa> pricingByProduct = pricingRepo.findAll().stream()
                .filter(p -> p.getProductId() != null)
                .collect(Collectors.toMap(ProductPricingJpa::getProductId, p -> p, (a, b) -> a));

        Map<String, Object[]> salesByProduct = new HashMap<>();
        for (Object[] row : productSalesFactRepo.aggregateRotationData(from)) {
            String pid = (String) row[0];
            salesByProduct.put(pid, row);
        }

        List<ProductRotationDTO> results = new ArrayList<>();

        for (Map.Entry<String, ProductJpa> entry : productById.entrySet()) {
            String pid = entry.getKey();
            ProductJpa product = entry.getValue();
            if (!Boolean.TRUE.equals(product.getActif())) continue;

            double totalStock = stockByProduct.getOrDefault(pid, 0.0);
            if (totalStock <= 0) continue;

            Object[] salesRow = salesByProduct.get(pid);
            double qtySold = 0;
            if (salesRow != null && salesRow[1] != null) {
                qtySold = ((Number) salesRow[1]).doubleValue();
            }

            double avgDailySale = qtySold / (double) periodDays;
            double rotationScore = avgDailySale > 0 ? totalStock / avgDailySale : Double.MAX_VALUE;

            String rotationLevel;
            if (qtySold == 0) {
                rotationLevel = "LOW";
            } else if (rotationScore <= 30) {
                rotationLevel = "HIGH";
            } else if (rotationScore <= 90) {
                rotationLevel = "MEDIUM";
            } else {
                rotationLevel = "LOW";
            }

            ProductPricingJpa pricing = pricingByProduct.get(pid);
            BigDecimal stockValueTtc = BigDecimal.ZERO;
            if (pricing != null && pricing.getPrixVente() != null && pricing.getPrixVente() > 0) {
                stockValueTtc = BigDecimal.valueOf(totalStock * pricing.getPrixVente())
                        .setScale(2, RoundingMode.HALF_UP);
            }

            results.add(ProductRotationDTO.builder()
                    .productId(pid)
                    .productName(product.getNom())
                    .sku(product.getSku())
                    .categoryId(product.getCategorieId())
                    .qtySold(Math.round(qtySold))
                    .averageStock(totalStock)
                    .rotationScore(rotationScore)
                    .rotationLevel(rotationLevel)
                    .stockValueTtc(stockValueTtc)
                    .build());
        }

        results.sort((a, b) -> Double.compare(a.getRotationScore(), b.getRotationScore()));
        return results.stream().limit(safeLimit).toList();
    }

    public List<DeadStockDTO> getDeadStock(int days) {
        LocalDate now = LocalDate.now();
        int periodDays = Math.max(1, Math.min(days, 365));
        LocalDate from = now.minusDays(periodDays);

        List<String> deadIds = productSalesFactRepo.findDeadStockProductIds(from);

        Map<String, ProductJpa> productById = productRepo.findAll().stream()
                .filter(p -> p.getId() != null && deadIds.contains(p.getId()))
                .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

        Map<String, Double> stockByProduct = buildStockByProduct(productById);
        stockByProduct.keySet().retainAll(deadIds);

        Map<String, ProductPricingJpa> pricingByProduct = pricingRepo.findAll().stream()
                .filter(p -> p.getProductId() != null && deadIds.contains(p.getProductId()))
                .collect(Collectors.toMap(ProductPricingJpa::getProductId, p -> p, (a, b) -> a));

        Map<String, LocalDate> lastSaleByProduct = new HashMap<>();
        for (Object[] row : productSalesFactRepo.aggregateRotationData(from)) {
            String pid = (String) row[0];
            if (deadIds.contains(pid) && row[2] instanceof LocalDate) {
                lastSaleByProduct.put(pid, (LocalDate) row[2]);
            }
        }

        List<DeadStockDTO> results = new ArrayList<>();

        for (String pid : deadIds) {
            ProductJpa product = productById.get(pid);
            if (product == null) continue;
            if (!Boolean.TRUE.equals(product.getActif())) continue;

            double totalStock = stockByProduct.getOrDefault(pid, 0.0);
            if (totalStock <= 0) continue;

            LocalDate lastSale = lastSaleByProduct.get(pid);
            long daysSinceLastSale = lastSale != null ? ChronoUnit.DAYS.between(lastSale, now) : periodDays;

            ProductPricingJpa pricing = pricingByProduct.get(pid);
            BigDecimal stockValueTtc = BigDecimal.ZERO;
            if (pricing != null && pricing.getPrixVente() != null && pricing.getPrixVente() > 0) {
                stockValueTtc = BigDecimal.valueOf(totalStock * pricing.getPrixVente())
                        .setScale(2, RoundingMode.HALF_UP);
            }

            results.add(DeadStockDTO.builder()
                    .productId(pid)
                    .productName(product.getNom())
                    .sku(product.getSku())
                    .categoryId(product.getCategorieId())
                    .currentStock(Math.round(totalStock))
                    .stockValueTtc(stockValueTtc)
                    .daysSinceLastSale(daysSinceLastSale)
                    .build());
        }

        results.sort((a, b) -> Long.compare(b.getDaysSinceLastSale(), a.getDaysSinceLastSale()));
        return results;
    }

    public AbcAnalysisResponse getAbcAnalysis(int days) {
        LocalDate now = LocalDate.now();
        int periodDays = Math.max(1, Math.min(days, 365));
        LocalDate from = now.minusDays(periodDays);

        Map<String, ProductJpa> productById = productRepo.findAll().stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

        List<Object[]> rows = productSalesFactRepo.aggregateTopSelling(from);

        List<AbcItemDTO> items = new ArrayList<>();
        double totalRevenue = 0;

        for (Object[] row : rows) {
            String productId = (String) row[0];
            ProductJpa product = productById.get(productId);
            if (product == null || !Boolean.TRUE.equals(product.getActif())) continue;

            double revenue = row[2] != null ? ((Number) row[2]).doubleValue() : 0.0;
            if (revenue <= 0) continue;

            totalRevenue += revenue;
            items.add(AbcItemDTO.builder()
                    .productId(productId)
                    .productName(product.getNom())
                    .sku(product.getSku())
                    .revenueTtc(BigDecimal.valueOf(revenue).setScale(2, RoundingMode.HALF_UP))
                    .revenuePercent(0)
                    .cumulativePercent(0)
                    .abcClass("")
                    .build());
        }

        items.sort((a, b) -> b.getRevenueTtc().compareTo(a.getRevenueTtc()));

        double cumul = 0;
        long classA = 0, classB = 0, classC = 0;
        BigDecimal revA = BigDecimal.ZERO, revB = BigDecimal.ZERO, revC = BigDecimal.ZERO;

        for (AbcItemDTO item : items) {
            double pct = totalRevenue > 0 ? item.getRevenueTtc().doubleValue() / totalRevenue * 100 : 0;
            item.setRevenuePercent(pct);
            cumul += pct;
            item.setCumulativePercent(Math.min(cumul, 100.0));

            if (cumul <= 80.0) {
                item.setAbcClass("A");
                classA++;
                revA = revA.add(item.getRevenueTtc());
            } else if (cumul <= 95.0) {
                item.setAbcClass("B");
                classB++;
                revB = revB.add(item.getRevenueTtc());
            } else {
                item.setAbcClass("C");
                classC++;
                revC = revC.add(item.getRevenueTtc());
            }
        }

        long totalItems = classA + classB + classC;

        AbcSummaryDTO summary = AbcSummaryDTO.builder()
                .classACount(classA)
                .classBCount(classB)
                .classCCount(classC)
                .classARevenue(revA.setScale(2, RoundingMode.HALF_UP))
                .classBRevenue(revB.setScale(2, RoundingMode.HALF_UP))
                .classCRevenue(revC.setScale(2, RoundingMode.HALF_UP))
                .classAPercentOfCatalog(totalItems > 0 ? (double) classA / totalItems * 100 : 0)
                .classBPercentOfCatalog(totalItems > 0 ? (double) classB / totalItems * 100 : 0)
                .classCPercentOfCatalog(totalItems > 0 ? (double) classC / totalItems * 100 : 0)
                .build();

        return AbcAnalysisResponse.builder().items(items).summary(summary).build();
    }

    public List<ProductProfitabilityDTO> getProductProfitability(int days, int limit) {
        LocalDate now = LocalDate.now();
        int periodDays = Math.max(1, Math.min(days, 365));
        LocalDate from = now.minusDays(periodDays);
        int safeLimit = Math.max(1, Math.min(limit, 500));

        Map<String, ProductJpa> productById = productRepo.findAll().stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

        List<Object[]> rows = productSalesFactRepo.aggregateProfitability(from);

        return rows.stream()
                .limit(safeLimit)
                .map(row -> {
                    String productId = (String) row[0];
                    Double revenueHtVal = row[1] != null ? ((Number) row[1]).doubleValue() : null;
                    Double costHtVal = row[2] != null ? ((Number) row[2]).doubleValue() : null;
                    Double grossProfitHtVal = row[3] != null ? ((Number) row[3]).doubleValue() : null;

                    BigDecimal revenueHt = revenueHtVal != null ? BigDecimal.valueOf(revenueHtVal).setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
                    BigDecimal costHt = costHtVal != null ? BigDecimal.valueOf(costHtVal).setScale(2, RoundingMode.HALF_UP) : null;
                    BigDecimal grossProfitHt = grossProfitHtVal != null ? BigDecimal.valueOf(grossProfitHtVal).setScale(2, RoundingMode.HALF_UP) : null;

                    Double marginPct = (grossProfitHt != null && revenueHt.compareTo(BigDecimal.ZERO) > 0)
                            ? ch.sghaier.mystocky.services.pricing.PricingDomainService.computeHistoricalMarginPct(grossProfitHt, revenueHt)
                            : null;

                    ProductJpa product = productById.get(productId);
                    return ProductProfitabilityDTO.builder()
                            .productId(productId)
                            .productName(product != null ? product.getNom() : "")
                            .sku(product != null ? product.getSku() : "")
                            .revenueTtc(revenueHt)
                            .costHt(costHt)
                            .grossProfitHt(grossProfitHt)
                            .marginPercent(marginPct)
                            .build();
                })
                .toList();
    }

    public List<ProductHealthScoreDTO> getProductHealthScores(int days) {
        LocalDate now = LocalDate.now();
        int periodDays = Math.max(1, Math.min(days, 365));
        LocalDate from = now.minusDays(periodDays);

        Map<String, ProductJpa> productById = productRepo.findAll().stream()
                .filter(p -> p.getId() != null && Boolean.TRUE.equals(p.getActif()))
                .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

        Map<String, Object[]> rotationData = new HashMap<>();
        for (Object[] row : productSalesFactRepo.aggregateRotationData(from)) {
            String pid = (String) row[0];
            if (productById.containsKey(pid)) rotationData.put(pid, row);
        }

        Map<String, Double> stockByProduct = buildStockByProduct(productById);

        Map<String, Object[]> profitabilityData = new HashMap<>();
        for (Object[] row : productSalesFactRepo.aggregateProfitability(from)) {
            String pid = (String) row[0];
            if (productById.containsKey(pid)) profitabilityData.put(pid, row);
        }

        Set<String> deadStockIds = new HashSet<>(productSalesFactRepo.findDeadStockProductIds(from));

        // ABC classification
        List<AbcItemDTO> abcItems = new ArrayList<>();
        double totalRevenue = 0;
        for (Map.Entry<String, Object[]> entry : profitabilityData.entrySet()) {
            String pid = entry.getKey();
            Object[] row = entry.getValue();
            double revenue = row[2] != null ? ((Number) row[2]).doubleValue() : 0.0;
            if (revenue <= 0) continue;
            totalRevenue += revenue;
            abcItems.add(AbcItemDTO.builder().productId(pid).revenueTtc(BigDecimal.valueOf(revenue)).build());
        }
        abcItems.sort((a, b) -> b.getRevenueTtc().compareTo(a.getRevenueTtc()));
        Map<String, String> abcClassByProduct = new HashMap<>();
        double cumul = 0;
        for (AbcItemDTO item : abcItems) {
            double pct = totalRevenue > 0 ? item.getRevenueTtc().doubleValue() / totalRevenue * 100 : 0;
            cumul += pct;
            if (cumul <= 80.0) abcClassByProduct.put(item.getProductId(), "A");
            else if (cumul <= 95.0) abcClassByProduct.put(item.getProductId(), "B");
            else abcClassByProduct.put(item.getProductId(), "C");
        }

        List<ProductHealthScoreDTO> results = new ArrayList<>();

        for (String pid : productById.keySet()) {
            ProductJpa product = productById.get(pid);
            if (product == null) continue;

            // Rotation score (30pts)
            Object[] rotRow = rotationData.get(pid);
            double qtySold = rotRow != null && rotRow[1] != null ? ((Number) rotRow[1]).doubleValue() : 0.0;
            double avgStock = stockByProduct.getOrDefault(pid, 0.0);
            double avgDailySale = qtySold / (double) periodDays;
            double daysCoverage = avgDailySale > 0 ? avgStock / avgDailySale : Double.MAX_VALUE;

            String rotationLevel;
            int rotationPts;
            if (qtySold == 0) {
                rotationLevel = "LOW";
                rotationPts = 0;
            } else if (daysCoverage <= 30) {
                rotationLevel = "HIGH";
                rotationPts = 30;
            } else if (daysCoverage <= 90) {
                rotationLevel = "MEDIUM";
                rotationPts = 15;
            } else {
                rotationLevel = "LOW";
                rotationPts = 0;
            }

            // Profitability score (30pts)
            Object[] profRow = profitabilityData.get(pid);
            double marginPct = 0;
            if (profRow != null) {
                double costHt = profRow[4] != null ? ((Number) profRow[4]).doubleValue() : 0.0;
                double grossProfitHt = profRow[5] != null ? ((Number) profRow[5]).doubleValue() : 0.0;
                marginPct = costHt > 0 ? grossProfitHt / costHt * 100 : 0;
            }
            int profitPts = marginPct >= 30 ? 30 : marginPct >= 10 ? 15 : 0;

            // ABC score (20pts)
            String abcClass = abcClassByProduct.getOrDefault(pid, "C");
            int abcPts = "A".equals(abcClass) ? 20 : "B".equals(abcClass) ? 10 : 0;

            // Dead stock risk (20pts)
            boolean isDead = deadStockIds.contains(pid) && avgStock > 0;
            int deadPts = isDead ? 0 : 20;

            int totalScore = rotationPts + profitPts + abcPts + deadPts;

            String healthLevel;
            if (totalScore >= 80) healthLevel = "STAR";
            else if (totalScore >= 60) healthLevel = "HEALTHY";
            else if (totalScore >= 40) healthLevel = "WATCH";
            else healthLevel = "CRITICAL";

            results.add(ProductHealthScoreDTO.builder()
                    .productId(pid)
                    .productName(product.getNom())
                    .sku(product.getSku())
                    .categoryId(product.getCategorieId())
                    .healthScore(totalScore)
                    .healthLevel(healthLevel)
                    .rotationLevel(rotationLevel)
                    .marginPercent(Math.round(marginPct * 100.0) / 100.0)
                    .abcClass(abcClass)
                    .deadStock(isDead)
                    .build());
        }

        results.sort((a, b) -> Integer.compare(b.getHealthScore(), a.getHealthScore()));
        return results;
    }

    public ch.sghaier.mystocky.dto.PagedResponse<ProductHealthScoreDTO> getProductHealthScoresPaged(int days, int page, int pageSize) {
        java.util.List<ProductHealthScoreDTO> all = getProductHealthScores(days);
        int total = all.size();
        int start = page * pageSize;
        int end = Math.min(start + pageSize, total);
        java.util.List<ProductHealthScoreDTO> content = start < total ? all.subList(start, end) : java.util.List.of();
        int totalPages = (int) Math.ceil((double) total / pageSize);
        return ch.sghaier.mystocky.dto.PagedResponse.<ProductHealthScoreDTO>builder()
                .content(content)
                .page(page)
                .pageSize(pageSize)
                .totalElements((long) total)
                .totalPages(totalPages)
                .hasNext(page < totalPages - 1)
                .hasPrevious(page > 0)
                .build();
    }

    public RecommendationResponse getRecommendations(int days) {
        LocalDate now = LocalDate.now();
        int periodDays = Math.max(1, Math.min(days, 365));
        LocalDate from = now.minusDays(periodDays);

        Map<String, ProductJpa> productById = productRepo.findAll().stream()
                .filter(p -> p.getId() != null && Boolean.TRUE.equals(p.getActif()))
                .collect(Collectors.toMap(ProductJpa::getId, p -> p, (a, b) -> a));

        Map<String, Object[]> rotationData = new HashMap<>();
        for (Object[] row : productSalesFactRepo.aggregateRotationData(from)) {
            String pid = (String) row[0];
            if (productById.containsKey(pid)) rotationData.put(pid, row);
        }

        Map<String, Double> stockByProduct = buildStockByProduct(productById);

        Map<String, Double> stockValueByProduct = new HashMap<>();
        Map<String, ProductPricingJpa> pricingByProduct = pricingRepo.findAll().stream()
                .filter(p -> p.getProductId() != null && productById.containsKey(p.getProductId()))
                .collect(Collectors.toMap(ProductPricingJpa::getProductId, p -> p, (a, b) -> a));
        for (String pid : productById.keySet()) {
            ProductPricingJpa pricing = pricingByProduct.get(pid);
            Double stock = stockByProduct.getOrDefault(pid, 0.0);
            double value = 0;
            if (pricing != null && pricing.getPrixVente() != null && pricing.getPrixVente() > 0 && stock > 0) {
                value = stock * pricing.getPrixVente();
            }
            stockValueByProduct.put(pid, value);
        }

        Map<String, Object[]> profitabilityData = new HashMap<>();
        for (Object[] row : productSalesFactRepo.aggregateProfitability(from)) {
            String pid = (String) row[0];
            if (productById.containsKey(pid)) profitabilityData.put(pid, row);
        }

        Set<String> deadStockIds = new HashSet<>(productSalesFactRepo.findDeadStockProductIds(from));

        // ABC classification
        List<AbcItemDTO> abcItems = new ArrayList<>();
        double totalRevenue = 0;
        for (Map.Entry<String, Object[]> entry : profitabilityData.entrySet()) {
            String pid = entry.getKey();
            Object[] row = entry.getValue();
            double revenue = row[2] != null ? ((Number) row[2]).doubleValue() : 0.0;
            if (revenue <= 0) continue;
            totalRevenue += revenue;
            abcItems.add(AbcItemDTO.builder().productId(pid).revenueTtc(BigDecimal.valueOf(revenue)).build());
        }
        abcItems.sort((a, b) -> b.getRevenueTtc().compareTo(a.getRevenueTtc()));
        Map<String, String> abcClassByProduct = new HashMap<>();
        double cumul = 0;
        for (AbcItemDTO item : abcItems) {
            double pct = totalRevenue > 0 ? item.getRevenueTtc().doubleValue() / totalRevenue * 100 : 0;
            cumul += pct;
            if (cumul <= 80.0) abcClassByProduct.put(item.getProductId(), "A");
            else if (cumul <= 95.0) abcClassByProduct.put(item.getProductId(), "B");
            else abcClassByProduct.put(item.getProductId(), "C");
        }

        List<RecommendationDTO> items = new ArrayList<>();
        long cReorder = 0, cLiquidate = 0, cDiscontinue = 0, cPromote = 0, cMonitor = 0, cStar = 0;

        for (String pid : productById.keySet()) {
            ProductJpa product = productById.get(pid);

            Object[] rotRow = rotationData.get(pid);
            double qtySold = rotRow != null && rotRow[1] != null ? ((Number) rotRow[1]).doubleValue() : 0.0;
            double avgStock = stockByProduct.getOrDefault(pid, 0.0);
            double avgDailySale = qtySold / (double) periodDays;
            double rotationDays = avgDailySale > 0 ? avgStock / avgDailySale : 365;

            boolean isDead = deadStockIds.contains(pid) && avgStock > 0;
            String velocity = isDead ? "STALLED" : rotationDays <= 30 ? "FAST_MOVING" : rotationDays <= 90 ? "NORMAL" : "SLOW_MOVING";

            Object[] profRow = profitabilityData.get(pid);
            double marginPct = 0;
            if (profRow != null) {
                double costHt = profRow[4] != null ? ((Number) profRow[4]).doubleValue() : 0.0;
                double grossProfitHt = profRow[5] != null ? ((Number) profRow[5]).doubleValue() : 0.0;
                marginPct = costHt > 0 ? grossProfitHt / costHt * 100 : 0;
            }

            String abcClass = abcClassByProduct.getOrDefault(pid, "C");
            int rotationPts = "FAST_MOVING".equals(velocity) ? 30 : "NORMAL".equals(velocity) ? 15 : 0;
            int profitPts = marginPct >= 30 ? 30 : marginPct >= 10 ? 15 : 0;
            int abcPts = "A".equals(abcClass) ? 20 : "B".equals(abcClass) ? 10 : 0;
            int deadPts = isDead ? 0 : 20;
            int healthScore = rotationPts + profitPts + abcPts + deadPts;

            long daysSinceLastSale = 0;
            if (rotRow != null && rotRow[2] instanceof LocalDate) {
                daysSinceLastSale = ChronoUnit.DAYS.between((LocalDate) rotRow[2], now);
            }

            RecommendationEngine.ProductKpiData kpiData = new RecommendationEngine.ProductKpiData(
                    pid, product.getNom(), product.getSku(),
                    healthScore, rotationDays, velocity, abcClass,
                    marginPct, Math.round(avgStock), stockValueByProduct.getOrDefault(pid, 0.0),
                    daysSinceLastSale, isDead
            );

            Optional<RecommendationDTO> recOpt = recommendationEngine.evaluate(kpiData);
            if (recOpt.isPresent()) {
                RecommendationDTO rec = recOpt.get();
                items.add(rec);
                String a = rec.getAction();
                if ("REORDER".equals(a)) cReorder++;
                else if ("LIQUIDATE".equals(a)) cLiquidate++;
                else if ("DISCONTINUE".equals(a)) cDiscontinue++;
                else if ("PROMOTE".equals(a)) cPromote++;
                else if ("MONITOR".equals(a)) cMonitor++;
                else if ("STAR".equals(a)) cStar++;
            }
        }

        items.sort((a, b) -> Integer.compare(b.getUrgencyScore(), a.getUrgencyScore()));

        RecommendationSummary summary = RecommendationSummary.builder()
                .total(items.size())
                .reorder(cReorder).liquidate(cLiquidate).discontinue(cDiscontinue)
                .promote(cPromote).monitor(cMonitor).star(cStar)
                .build();

        return RecommendationResponse.builder()
                .generatedAt(LocalDateTime.now())
                .summary(summary)
                .items(items)
                .build();
    }
}
