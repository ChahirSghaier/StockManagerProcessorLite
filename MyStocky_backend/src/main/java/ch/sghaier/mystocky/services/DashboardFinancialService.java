package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.dashboard.ProductProfitabilityDTO;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class DashboardFinancialService {

    private static final int SCALE_MONEY = 3;
    private static final int MAX_DASHBOARD_PRODUCTS = 5000;
    private static final int MAX_DASHBOARD_FACTURES = 5000;

    private final JpaProductRepository jpaProductRepository;
    private final JpaStockBalanceRepository stockBalanceRepository;
    private final InvoiceQueryService invoiceQueryService;

    public List<ProductProfitabilityDTO> getProductProfitabilityRanking(int limit) {
        log.info("Product profitability ranking requested, limit: {}", limit);

        LocalDateTime now = LocalDateTime.now();
        List<ProductJpa> allProducts = loadProductsForDashboard();
        Map<String, Double> stockByProductId = loadStockQuantities(allProducts);
        List<Facture> factures = loadFacturesForDashboard();
        Map<String, ProductJpa> productById = indexProductsById(allProducts);

        MonthWindow currentMonth = monthWindow(now);

        List<ProductProfitabilityDTO> profitabilityList = allProducts.stream()
                .filter(this::isActiveProduct)
                .map(product -> calculateProductProfitability(product, factures, productById, stockByProductId, currentMonth))
                .filter(Objects::nonNull)
                .toList();

        BigDecimal totalRevenue = profitabilityList.stream()
                .map(ProductProfitabilityDTO::getTotalRevenue)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        profitabilityList = profitabilityList.stream()
                .map(dto -> {
                    if (totalRevenue.compareTo(BigDecimal.ZERO) > 0) {
                        Double contributionPercent = dto.getTotalRevenue()
                                .divide(totalRevenue, MathContext.DECIMAL64)
                                .multiply(BigDecimal.valueOf(100))
                                .doubleValue();
                        dto.setRevenueContributionPercent(roundPercent(contributionPercent));
                    }
                    return dto;
                })
                .toList();

        profitabilityList = profitabilityList.stream()
                .map(this::calculateProfitabilityScore)
                .sorted(Comparator.comparing(ProductProfitabilityDTO::getProfitabilityScore).reversed())
                .toList();

        List<ProductProfitabilityDTO> ranked = new ArrayList<>();
        for (int i = 0; i < profitabilityList.size(); i++) {
            ProductProfitabilityDTO dto = profitabilityList.get(i);
            dto.setRank(i + 1);
            ranked.add(dto);
        }

        int safeLimit = Math.max(1, Math.min(limit, ranked.size()));
        return ranked.stream()
                .limit(safeLimit)
                .toList();
    }

    private ProductProfitabilityDTO calculateProductProfitability(
            ProductJpa product,
            List<Facture> factures,
            Map<String, ProductJpa> productById,
            Map<String, Double> stockByProductId,
            MonthWindow currentMonth
    ) {
        String productId = product.getId();
        if (productId == null) return null;

        List<Facture> salesInvoices = factures.stream()
                .filter(this::isSalesInvoice)
                .filter(facture -> facture.getStatut() == FactureStatus.PAYEE)
                .filter(facture -> isInWindow(resolveInvoiceTimestamp(facture), currentMonth))
                .filter(facture -> hasProductLine(facture, productId))
                .toList();

        List<Facture> purchaseInvoices = factures.stream()
                .filter(this::isPurchaseInvoiceForStock)
                .filter(facture -> isInWindow(resolveInvoiceTimestamp(facture), currentMonth))
                .filter(facture -> hasProductLine(facture, productId))
                .toList();

        if (salesInvoices.isEmpty() && purchaseInvoices.isEmpty()) {
            return null;
        }

        BigDecimal totalSoldQuantity = BigDecimal.ZERO;
        BigDecimal totalPurchasedQuantity = BigDecimal.ZERO;
        BigDecimal totalRevenue = BigDecimal.ZERO;
        BigDecimal totalCost = BigDecimal.ZERO;
        int salesCount = salesInvoices.size();
        int purchaseCount = purchaseInvoices.size();

        boolean hasCostSnapshot = false;
        for (Facture invoice : salesInvoices) {
            for (LigneFacture line : safeLines(invoice)) {
                if (productId.equals(normalize(line.getProduitId()))) {
                    BigDecimal qty = toQuantity(line);
                    BigDecimal lineAmount = line.getNetHT() != null
                            ? line.getNetHT()
                            : (line.getPrixUnitaire() != null ? line.getPrixUnitaire().multiply(qty) : BigDecimal.ZERO);
                    totalSoldQuantity = totalSoldQuantity.add(qty);
                    totalRevenue = totalRevenue.add(lineAmount);

                    if (line.getCoutTotalHT() != null) {
                        totalCost = totalCost.add(line.getCoutTotalHT());
                        hasCostSnapshot = true;
                    }
                }
            }
        }

        for (Facture invoice : purchaseInvoices) {
            for (LigneFacture line : safeLines(invoice)) {
                if (productId.equals(normalize(line.getProduitId()))) {
                    BigDecimal qty = toQuantity(line);
                    totalPurchasedQuantity = totalPurchasedQuantity.add(qty);
                }
            }
        }

        BigDecimal totalMarginGenerated = hasCostSnapshot ? totalRevenue.subtract(totalCost) : null;
        Double marginRatePercent = (hasCostSnapshot && totalRevenue.compareTo(BigDecimal.ZERO) > 0)
                ? ch.sghaier.mystocky.services.pricing.PricingDomainService.computeHistoricalMarginPct(totalMarginGenerated, totalRevenue)
                : null;

        long daysInMonth = ChronoUnit.DAYS.between(currentMonth.start(), currentMonth.end());
        Double rotationSpeed = daysInMonth > 0
                ? totalSoldQuantity.divide(BigDecimal.valueOf(daysInMonth), MathContext.DECIMAL64).doubleValue()
                : 0d;

        Double averageDaysBetweenPurchaseAndSale = calculateAverageDaysBetweenPurchaseAndSale(
                productId, salesInvoices, purchaseInvoices
        );

        BigDecimal currentStock = BigDecimal.valueOf(stockByProductId.getOrDefault(product.getId(), 0d));
        Double turnoverRate = currentStock.compareTo(BigDecimal.ZERO) > 0
                ? totalSoldQuantity.divide(currentStock, MathContext.DECIMAL64).doubleValue()
                : 0d;

        return ProductProfitabilityDTO.builder()
                .productId(productId)
                .productName(product.getNom() != null ? product.getNom() : "")
                .productReference(product.getSku() != null ? product.getSku() : "")
                .categoryName(product.getCategorieId() != null ? product.getCategorieId() : "")
                .totalMarginGenerated(scaleMoney(totalMarginGenerated))
                .marginRatePercent(roundPercent(marginRatePercent))
                .salesCount(salesCount)
                .purchaseCount(purchaseCount)
                .totalSoldQuantity(totalSoldQuantity)
                .totalPurchasedQuantity(totalPurchasedQuantity)
                .rotationSpeed(rotationSpeed)
                .averageDaysBetweenPurchaseAndSale(averageDaysBetweenPurchaseAndSale)
                .turnoverRate(turnoverRate)
                .totalRevenue(scaleMoney(totalRevenue))
                .build();
    }

    private ProductProfitabilityDTO calculateProfitabilityScore(ProductProfitabilityDTO dto) {
        double marginWeight = 0.35;
        double revenueWeight = 0.25;
        double rotationWeight = 0.20;
        double salesWeight = 0.10;
        double contributionWeight = 0.10;

        double marginScore = normalizeScore(dto.getMarginRatePercent(), 0, 100);
        double revenueScore = normalizeScore(dto.getTotalRevenue().doubleValue(), 0, 10000);
        double rotationScore = normalizeScore(dto.getRotationSpeed(), 0, 100);
        double salesScore = normalizeScore(dto.getSalesCount(), 0, 100);
        double contributionScore = normalizeScore(dto.getRevenueContributionPercent(), 0, 100);

        double compositeScore = (marginScore * marginWeight)
                + (revenueScore * revenueWeight)
                + (rotationScore * rotationWeight)
                + (salesScore * salesWeight)
                + (contributionScore * contributionWeight);

        dto.setProfitabilityScore(roundPercent(compositeScore));
        return dto;
    }

    private Double calculateAverageDaysBetweenPurchaseAndSale(
            String productId,
            List<Facture> salesInvoices,
            List<Facture> purchaseInvoices
    ) {
        if (salesInvoices.isEmpty() || purchaseInvoices.isEmpty()) {
            return null;
        }

        List<Long> dayDifferences = new ArrayList<>();

        for (Facture saleInvoice : salesInvoices) {
            LocalDateTime saleDate = resolveInvoiceTimestamp(saleInvoice);

            for (Facture purchaseInvoice : purchaseInvoices) {
                LocalDateTime purchaseDate = resolveInvoiceTimestamp(purchaseInvoice);

                if (saleDate.isAfter(purchaseDate)) {
                    long days = ChronoUnit.DAYS.between(purchaseDate, saleDate);
                    dayDifferences.add(days);
                }
            }
        }

        if (dayDifferences.isEmpty()) {
            return null;
        }

        double average = dayDifferences.stream()
                .mapToLong(Long::longValue)
                .average()
                .orElse(0d);

        return roundPercent(average);
    }

    private double normalizeScore(Number value, double min, double max) {
        if (value == null || max <= min) return 0d;
        double normalized = (value.doubleValue() - min) / (max - min);
        return Math.max(0, Math.min(100, normalized * 100));
    }

    private boolean hasProductLine(Facture invoice, String productId) {
        return safeLines(invoice).stream()
                .anyMatch(line -> productId.equals(normalize(line.getProduitId())));
    }

    private List<ProductJpa> loadProductsForDashboard() {
        return jpaProductRepository.findDashboardWindow(
                PageRequest.of(0, MAX_DASHBOARD_PRODUCTS, Sort.by(Sort.Direction.DESC, "dateModification", "dateCreation"))
        ).getContent();
    }

    private List<Facture> loadFacturesForDashboard() {
        return safeList(invoiceQueryService.loadRecentFactures(MAX_DASHBOARD_FACTURES));
    }

    private Map<String, ProductJpa> indexProductsById(List<ProductJpa> products) {
        return products.stream()
                .filter(p -> p.getId() != null)
                .collect(Collectors.toMap(ProductJpa::getId, p -> p));
    }

    private boolean isActiveProduct(ProductJpa product) {
        return product != null && product.getActif() != null && product.getActif();
    }

    private boolean isSalesInvoice(Facture facture) {
        return facture != null && facture.getType() != null && facture.getType().name().equals("VENTE");
    }

    private boolean isPurchaseInvoiceForStock(Facture facture) {
        return facture != null && facture.getType() != null && facture.getType().name().equals("ACHAT");
    }

    private LocalDateTime resolveInvoiceTimestamp(Facture facture) {
        if (facture == null) {
            return null;
        }
        if (facture.getDateCreation() != null) {
            return facture.getDateCreation();
        }
        if (facture.getDateEmission() != null) {
            return facture.getDateEmission().atStartOfDay();
        }
        return null;
    }

    private boolean isInWindow(LocalDateTime timestamp, MonthWindow window) {
        return timestamp != null && !timestamp.isBefore(window.start()) && !timestamp.isAfter(window.end());
    }

    private MonthWindow monthWindow(LocalDateTime now) {
        LocalDateTime start = now.withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime end = start.plusMonths(1).minusNanos(1);
        return new MonthWindow(start, end);
    }

    private List<LigneFacture> safeLines(Facture facture) {
        return facture != null && facture.getLignes() != null ? facture.getLignes() : List.of();
    }

    private BigDecimal toQuantity(LigneFacture line) {
        return line != null && line.getQuantite() != null
                ? BigDecimal.valueOf(line.getQuantite())
                : BigDecimal.ZERO;
    }

    private String normalize(String value) {
        return value != null ? value.trim() : "";
    }

    private <T> List<T> safeList(List<T> list) {
        return list != null ? list : List.of();
    }

    private Map<String, Double> loadStockQuantities(List<ProductJpa> products) {
        if (products.isEmpty()) return Map.of();
        List<String> ids = products.stream().map(ProductJpa::getId).toList();
        List<StockBalanceJpa> balances = stockBalanceRepository.findByProduct_IdIn(ids);
        Map<String, Double> stockMap = new HashMap<>();
        for (StockBalanceJpa b : balances) {
            if (b.getProduct() == null) continue;
            String pid = b.getProduct().getId();
            double qty = b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0d;
            stockMap.merge(pid, qty, Double::sum);
        }
        return stockMap;
    }

    private BigDecimal scaleMoney(BigDecimal value) {
        if (value == null) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private double safeRatioPercent(BigDecimal numerator, BigDecimal denominator) {
        if (numerator == null || denominator == null || denominator.compareTo(BigDecimal.ZERO) <= 0) {
            return 0d;
        }
        return numerator
                .divide(denominator, MathContext.DECIMAL64)
                .multiply(BigDecimal.valueOf(100))
                .doubleValue();
    }

    private Double roundPercent(double value) {
        if (Double.isNaN(value) || Double.isInfinite(value)) {
            return 0d;
        }
        return BigDecimal.valueOf(value)
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();
    }

    private record MonthWindow(LocalDateTime start, LocalDateTime end) {}
}
