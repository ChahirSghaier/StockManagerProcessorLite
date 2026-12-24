package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.charts.ChartTemporalSummary;
import ch.sghaier.mystocky.dto.charts.ChartTimeRange;
import ch.sghaier.mystocky.dto.charts.ChartsDataResponse;
import ch.sghaier.mystocky.dto.charts.InvoiceChartData;
import ch.sghaier.mystocky.dto.charts.RevenueChartData;
import ch.sghaier.mystocky.dto.charts.RevenueDataset;
import ch.sghaier.mystocky.dto.charts.SimplePieDataset;
import ch.sghaier.mystocky.dto.charts.StockChartData;
import ch.sghaier.mystocky.dto.charts.TopProductInsightResponse;
import ch.sghaier.mystocky.dto.charts.TopProductsChartData;
import ch.sghaier.mystocky.dto.charts.TopProductsDataset;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DashboardChartsService implements IDashboardChartsService {

    private static final int MAX_CHART_PRODUCTS = 5000;
    private static final int MAX_CHART_FACTURES = 5000;

    private final JpaProductRepository jpaProductRepository;
    private final InvoiceQueryService invoiceQueryService;

    @Override
    public ChartsDataResponse getAllCharts(String period) {
        ChartTimeRange range = ChartTimeRange.fromQuery(period);
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime from = range.resolveStart(now);

        List<ProductJpa> activeProducts = loadActiveProductsForCharts();
        List<Facture> factures = loadFacturesForCharts(from);

        List<ProductJpa> filteredProducts = filterProductsByRange(activeProducts, from);
        List<Facture> filteredFactures = filterFacturesByRange(factures, from);

        Map<String, ProductJpa> productsById = indexById(activeProducts);

        return new ChartsDataResponse(
                buildStockChart(filteredProducts),
                buildInvoiceChart(filteredFactures),
                buildRevenueChart(filteredFactures, range),
                buildTopProductsChart(filteredFactures, productsById),
                buildTemporalSummary(filteredFactures),
                range.apiValue()
        );
    }

    @Override
    public StockChartData getStockChart(String period) {
        ChartTimeRange range = ChartTimeRange.fromQuery(period);
        LocalDateTime from = range.resolveStart(LocalDateTime.now());
        List<ProductJpa> products = filterProductsByRange(loadActiveProductsForCharts(), from);
        return buildStockChart(products);
    }

    @Override
    public InvoiceChartData getInvoiceChart(String period) {
        ChartTimeRange range = ChartTimeRange.fromQuery(period);
        LocalDateTime from = range.resolveStart(LocalDateTime.now());
        List<Facture> factures = filterFacturesByRange(loadFacturesForCharts(from), from);
        return buildInvoiceChart(factures);
    }

    @Override
    public RevenueChartData getRevenueChart(String period) {
        ChartTimeRange range = ChartTimeRange.fromQuery(period);
        LocalDateTime from = range.resolveStart(LocalDateTime.now());
        List<Facture> factures = filterFacturesByRange(loadFacturesForCharts(from), from);
        return buildRevenueChart(factures, range);
    }

    @Override
    public TopProductsChartData getTopProductsChart(String period) {
        ChartTimeRange range = ChartTimeRange.fromQuery(period);
        LocalDateTime from = range.resolveStart(LocalDateTime.now());

        List<ProductJpa> activeProducts = loadActiveProductsForCharts();
        List<Facture> factures = filterFacturesByRange(loadFacturesForCharts(from), from);
        return buildTopProductsChart(factures, indexById(activeProducts));
    }

    private List<ProductJpa> loadActiveProductsForCharts() {
        return jpaProductRepository.findByActifTrue(
                PageRequest.of(0, MAX_CHART_PRODUCTS, Sort.by(Sort.Direction.DESC, "dateModification", "dateCreation"))
        ).getContent();
    }

    private List<Facture> loadFacturesForCharts(LocalDateTime from) {
        if (from == null) {
            return invoiceQueryService.loadRecentFactures(MAX_CHART_FACTURES);
        }
        return invoiceQueryService.loadFacturesSince(from, MAX_CHART_FACTURES);
    }

    private StockChartData buildStockChart(List<ProductJpa> products) {
        long enStock = products.stream()
                .filter(product -> "EN_STOCK".equalsIgnoreCase(safeStatus(product)))
                .count();
        long enCommande = products.stream()
                .filter(product -> "EN_COMMANDE".equalsIgnoreCase(safeStatus(product)))
                .count();
        long rupture = products.stream()
                .filter(product -> "RUPTURE".equalsIgnoreCase(safeStatus(product)))
                .count();

        return new StockChartData(
                List.of("En stock", "En commande", "Rupture"),
                List.of(new SimplePieDataset(
                        List.of((int) enStock, (int) enCommande, (int) rupture),
                        List.of("#16a34a", "#f59e0b", "#dc2626")
                ))
        );
    }

    private InvoiceChartData buildInvoiceChart(List<Facture> factures) {
        long payees = factures.stream().filter(f -> f != null && f.getStatut() == FactureStatus.PAYEE).count();
        long validees = factures.stream().filter(f -> f != null && f.getStatut() == FactureStatus.VALIDEE).count();
        long enAttente = factures.stream().filter(f -> f != null && f.getStatut() == FactureStatus.EN_ATTENTE).count();

        return new InvoiceChartData(
                List.of("Payees", "Validees", "En attente"),
                List.of(new SimplePieDataset(
                        List.of((int) payees, (int) validees, (int) enAttente),
                        List.of("#10b981", "#3b82f6", "#f59e0b")
                ))
        );
    }

    private RevenueChartData buildRevenueChart(List<Facture> factures, ChartTimeRange range) {
        if (range == null) {
            range = ChartTimeRange.DAYS_30;
        }

        if (range.isQuarter()) {
            return buildQuarterRevenueChart(factures);
        }

        return buildDailyRevenueChart(factures, range.days());
    }

    private RevenueChartData buildDailyRevenueChart(List<Facture> factures, int days) {
        LocalDate today = LocalDate.now();
        Map<LocalDate, BigDecimal> byDay = new LinkedHashMap<>();

        for (int i = days - 1; i >= 0; i -= 1) {
            byDay.put(today.minusDays(i), BigDecimal.ZERO);
        }

        for (Facture facture : factures) {
            if (!isPaidSalesInvoice(facture)) {
                continue;
            }

            LocalDateTime ts = resolveRevenueTimestamp(facture);
            if (ts == null) {
                continue;
            }

            LocalDate day = ts.toLocalDate();
            if (!byDay.containsKey(day)) {
                continue;
            }

            BigDecimal value = facture.getMontantTTC() != null ? facture.getMontantTTC() : BigDecimal.ZERO;
            byDay.merge(day, value, BigDecimal::add);
        }

        List<String> labels = byDay.keySet().stream()
                .map(LocalDate::toString)
                .toList();

        List<Double> values = byDay.values().stream()
                .map(value -> value.setScale(2, RoundingMode.HALF_UP).doubleValue())
                .toList();

        return new RevenueChartData(
                labels,
                List.of(new RevenueDataset(
                        "Revenus ventes payees (TND)",
                        values,
                        "#0ea5e9",
                        "rgba(14,165,233,0.20)"
                ))
        );
    }

    private RevenueChartData buildQuarterRevenueChart(List<Facture> factures) {
        YearMonth now = YearMonth.now();
        Map<YearMonth, BigDecimal> byMonth = new LinkedHashMap<>();

        for (int i = 2; i >= 0; i -= 1) {
            byMonth.put(now.minusMonths(i), BigDecimal.ZERO);
        }

        for (Facture facture : factures) {
            if (!isPaidSalesInvoice(facture)) {
                continue;
            }

            LocalDateTime ts = resolveRevenueTimestamp(facture);
            if (ts == null) {
                continue;
            }

            YearMonth month = YearMonth.from(ts);
            if (!byMonth.containsKey(month)) {
                continue;
            }

            BigDecimal value = facture.getMontantTTC() != null ? facture.getMontantTTC() : BigDecimal.ZERO;
            byMonth.merge(month, value, BigDecimal::add);
        }

        List<String> labels = byMonth.keySet().stream()
                .map(YearMonth::toString)
                .toList();

        List<Double> values = byMonth.values().stream()
                .map(value -> value.setScale(2, RoundingMode.HALF_UP).doubleValue())
                .toList();

        return new RevenueChartData(
                labels,
                List.of(new RevenueDataset(
                        "Revenus ventes payees (TND)",
                        values,
                        "#0ea5e9",
                        "rgba(14,165,233,0.20)"
                ))
        );
    }

    private TopProductsChartData buildTopProductsChart(List<Facture> factures, Map<String, ProductJpa> productsById) {
        Map<String, TopProductAggregation> aggregationsByProduct = new HashMap<>();

        for (Facture facture : factures) {
            registerSalesContribution(facture, productsById, aggregationsByProduct);
            registerPurchaseContribution(facture, productsById, aggregationsByProduct);
        }

        List<TopProductAggregation> topEntries = aggregationsByProduct.values().stream()
                .filter(entry -> entry.estimatedProfit.compareTo(BigDecimal.ZERO) > 0)
                .sorted(Comparator.comparing(TopProductAggregation::estimatedProfit).reversed())
                .limit(5)
                .toList();

        if (topEntries.isEmpty()) {
            return new TopProductsChartData(
                    List.of("Aucune vente"),
                    List.of(new TopProductsDataset("Profit estime (TND)", List.of(0), "#6366f1")),
                    List.of()
            );
        }

        List<String> labels = topEntries.stream().map(TopProductAggregation::label).toList();
        List<Integer> values = topEntries.stream()
                .map(TopProductAggregation::estimatedProfit)
                .map(value -> value.setScale(0, RoundingMode.HALF_UP).intValue())
                .toList();
        List<TopProductInsightResponse> insights = topEntries.stream()
                .map(entry -> new TopProductInsightResponse(
                        entry.productId,
                        entry.label,
                        scaleQuantity(entry.estimatedProfit),
                        entry.salesInvoiceIds.size(),
                        entry.purchaseInvoiceIds.size(),
                        scaleQuantity(entry.soldQuantity),
                        scaleQuantity(entry.purchasedQuantity)
                ))
                .toList();

        return new TopProductsChartData(
                labels,
                List.of(new TopProductsDataset("Profit estime (TND)", values, "#6366f1")),
                insights
        );
    }

    private void registerSalesContribution(
            Facture facture,
            Map<String, ProductJpa> productsById,
            Map<String, TopProductAggregation> aggregationsByProduct
    ) {
        if (!isCompletedSalesInvoice(facture)) {
            return;
        }

        for (LigneFacture line : safeLines(facture)) {
            String productId = normalize(line != null ? line.getProduitId() : null);
            if (productId == null) {
                continue;
            }

            BigDecimal qty = toQuantity(line);
            if (qty.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            ProductJpa product = productsById.get(productId);
            BigDecimal unitSale = line != null && line.getPrixUnitaire() != null ? line.getPrixUnitaire() : BigDecimal.ZERO;
            BigDecimal unitCost = resolveProductCost(product);
            if (unitCost.compareTo(BigDecimal.ZERO) <= 0 && unitSale.compareTo(BigDecimal.ZERO) > 0) {
                unitCost = unitSale.multiply(new BigDecimal("0.70"));
            }

            BigDecimal unitMargin = unitSale.subtract(unitCost).max(BigDecimal.ZERO);
            if (unitMargin.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            TopProductAggregation aggregation = aggregationsByProduct.computeIfAbsent(
                    productId,
                    ignored -> new TopProductAggregation(productId, buildProductKey(line, product))
            );
            aggregation.estimatedProfit = aggregation.estimatedProfit.add(unitMargin.multiply(qty));
            aggregation.soldQuantity = aggregation.soldQuantity.add(qty);

            String factureId = normalize(facture.getId());
            if (factureId != null) {
                aggregation.salesInvoiceIds.add(factureId);
            }
        }
    }

    private void registerPurchaseContribution(
            Facture facture,
            Map<String, ProductJpa> productsById,
            Map<String, TopProductAggregation> aggregationsByProduct
    ) {
        if (facture == null || !TypeFacture.ACHAT.equals(facture.getType()) || FactureStatus.ANNULEE.equals(facture.getStatut())) {
            return;
        }

        for (LigneFacture line : safeLines(facture)) {
            String productId = normalize(line != null ? line.getProduitId() : null);
            if (productId == null) {
                continue;
            }

            BigDecimal qty = toQuantity(line);
            if (qty.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            ProductJpa product = productsById.get(productId);
            TopProductAggregation aggregation = aggregationsByProduct.computeIfAbsent(
                    productId,
                    ignored -> new TopProductAggregation(productId, buildProductKey(line, product))
            );
            aggregation.purchasedQuantity = aggregation.purchasedQuantity.add(qty);

            String factureId = normalize(facture.getId());
            if (factureId != null) {
                aggregation.purchaseInvoiceIds.add(factureId);
            }
        }
    }

    private ChartTemporalSummary buildTemporalSummary(List<Facture> factures) {
        int totalInvoices = (int) factures.stream().filter(f -> f != null).count();
        int salesInvoices = (int) factures.stream().filter(f -> f != null && f.getType() == TypeFacture.VENTE).count();
        int purchaseInvoices = (int) factures.stream().filter(f -> f != null && f.getType() == TypeFacture.ACHAT).count();
        int paidInvoices = (int) factures.stream().filter(f -> f != null && f.getStatut() == FactureStatus.PAYEE).count();
        int pendingInvoices = (int) factures.stream().filter(f -> f != null && f.getStatut() == FactureStatus.EN_ATTENTE).count();

        int documentRequiredInvoices = (int) factures.stream()
                .filter(this::requiresDocumentJustification)
                .count();
        int withRequiredDocumentInvoices = (int) factures.stream()
                .filter(f -> requiresDocumentJustification(f) && hasDocumentAttachment(f))
                .count();
        int autoCompliantInvoices = Math.max(0, totalInvoices - documentRequiredInvoices);
        int withDocumentInvoices = autoCompliantInvoices + withRequiredDocumentInvoices;
        int missingDocumentInvoices = Math.max(0, documentRequiredInvoices - withRequiredDocumentInvoices);

        return new ChartTemporalSummary(
                salesInvoices,
                purchaseInvoices,
                paidInvoices,
                pendingInvoices,
                withDocumentInvoices,
                totalInvoices,
                missingDocumentInvoices
        );
    }

    private List<ProductJpa> filterProductsByRange(List<ProductJpa> products, LocalDateTime from) {
        if (products == null || products.isEmpty()) {
            return List.of();
        }

        List<ProductJpa> filtered = products.stream()
                .filter(product -> isProductInRange(product, from))
                .toList();

        if (!filtered.isEmpty()) {
            return filtered;
        }

        return products;
    }

    private boolean isProductInRange(ProductJpa product, LocalDateTime from) {
        if (product == null || from == null) {
            return false;
        }

        return isAfterOrEqual(product.getDateModification(), from) || isAfterOrEqual(product.getDateCreation(), from);
    }

    private List<Facture> filterFacturesByRange(List<Facture> factures, LocalDateTime from) {
        if (factures == null || factures.isEmpty() || from == null) {
            return factures == null ? List.of() : factures;
        }

        return factures.stream()
                .filter(facture -> {
                    LocalDateTime ts = resolveFactureTimestamp(facture);
                    return ts != null && isAfterOrEqual(ts, from);
                })
                .toList();
    }

    private boolean isAfterOrEqual(LocalDateTime value, LocalDateTime from) {
        return value != null && (value.isAfter(from) || value.isEqual(from));
    }

    private LocalDateTime resolveFactureTimestamp(Facture facture) {
        if (facture == null) {
            return null;
        }

        if (facture.getDateCreation() != null) {
            return facture.getDateCreation();
        }
        if (facture.getDateModification() != null) {
            return facture.getDateModification();
        }
        if (facture.getDateEmission() != null) {
            return facture.getDateEmission().atStartOfDay();
        }
        return null;
    }

    private boolean isPaidSalesInvoice(Facture facture) {
        return facture != null
                && facture.getType() == TypeFacture.VENTE
                && facture.getStatut() == FactureStatus.PAYEE;
    }

    private boolean isCompletedSalesInvoice(Facture facture) {
        return facture != null
                && facture.getType() == TypeFacture.VENTE
                && (facture.getStatut() == FactureStatus.VALIDEE || facture.getStatut() == FactureStatus.PAYEE);
    }

    private LocalDateTime resolveRevenueTimestamp(Facture facture) {
        if (facture == null) {
            return null;
        }
        if (facture.getDatePaiement() != null) {
            return facture.getDatePaiement();
        }
        if (facture.getDateCreation() != null) {
            return facture.getDateCreation();
        }
        if (facture.getDateEmission() != null) {
            return facture.getDateEmission().atStartOfDay();
        }
        return null;
    }

    private boolean requiresDocumentJustification(Facture facture) {
        return facture != null && TypeFacture.ACHAT.equals(facture.getType());
    }
    private boolean hasDocumentAttachment(Facture facture) {
        return facture != null && facture.getDocumentScanne() != null && facture.getDocumentScanne().length > 0;
    }

    private List<LigneFacture> safeLines(Facture facture) {
        if (facture == null || facture.getLignes() == null) {
            return List.of();
        }
        return facture.getLignes();
    }

    private BigDecimal toQuantity(LigneFacture line) {
        if (line == null || line.getQuantite() == null) {
            return BigDecimal.ZERO;
        }
        double value = line.getQuantite();
        if (Double.isNaN(value) || Double.isInfinite(value) || value <= 0d) {
            return BigDecimal.ZERO;
        }
        return BigDecimal.valueOf(value);
    }

    private String safeStatus(ProductJpa product) {
        return product != null && product.getStatut() != null ? product.getStatut() : "";
    }

    private BigDecimal resolveProductCost(ProductJpa product) {
        if (product == null || product.getPrixAchat() == null) {
            return BigDecimal.ZERO;
        }
        return product.getPrixAchat().max(BigDecimal.ZERO);
    }

    private String buildProductKey(LigneFacture line, ProductJpa product) {
        if (product != null && product.getNom() != null && !product.getNom().isBlank()) {
            return product.getNom();
        }
        if (line != null && line.getNomProduit() != null && !line.getNomProduit().isBlank()) {
            return line.getNomProduit();
        }
        if (line != null && line.getProduitId() != null && !line.getProduitId().isBlank()) {
            return line.getProduitId();
        }
        return "Produit";
    }

    private String normalize(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private BigDecimal scaleQuantity(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value.setScale(3, RoundingMode.HALF_UP);
    }

    private Map<String, ProductJpa> indexById(List<ProductJpa> products) {
        Map<String, ProductJpa> index = new LinkedHashMap<>();
        for (ProductJpa product : products) {
            if (product != null && product.getId() != null) {
                index.put(product.getId(), product);
            }
        }
        return index;
    }

    private static final class TopProductAggregation {
        private final String productId;
        private final String label;
        private BigDecimal estimatedProfit = BigDecimal.ZERO;
        private BigDecimal soldQuantity = BigDecimal.ZERO;
        private BigDecimal purchasedQuantity = BigDecimal.ZERO;
        private final Set<String> salesInvoiceIds = new HashSet<>();
        private final Set<String> purchaseInvoiceIds = new HashSet<>();

        private TopProductAggregation(String productId, String label) {
            this.productId = productId;
            this.label = label;
        }

        private String label() {
            return label;
        }

        private BigDecimal estimatedProfit() {
            return estimatedProfit;
        }
    }
}
