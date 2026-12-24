package ch.sghaier.mystocky.explain;

import ch.sghaier.mystocky.dto.config.CustomerInsights;
import ch.sghaier.mystocky.dto.config.CustomerInsights.TopProduct;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.CustomerInsightsService;
import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class CustomerExplainProvider implements ExplainProvider {

    private final JpaCustomerRepository customerRepo;
    private final CustomerInsightsService insightsService;
    private final CompanyConfigService companyConfigService;

    @Override
    public boolean supports(EntityType entityType) {
        return entityType == EntityType.CUSTOMER;
    }

    @Override
    public ExplainContext explain(String entityId) {
        return explain(entityId, DecisionContext.current());
    }

    @Override
    public ExplainContext explain(String entityId, DecisionContext ctx) {
        Long customerId;
        try {
            customerId = Long.parseLong(entityId);
        } catch (NumberFormatException e) {
            return ExplainContext.builder()
                    .summary("Invalid customer ID: " + entityId)
                    .confidence(ConfidenceLevel.LOW)
                    .build();
        }

        Optional<CustomerJpa> opt = customerRepo.findById(customerId);
        if (opt.isEmpty()) {
            return ExplainContext.builder()
                    .summary("Customer not found: " + entityId)
                    .confidence(ConfidenceLevel.LOW)
                    .build();
        }

        CustomerJpa customer = opt.get();
        CustomerInsights insights;
        try {
            insights = (ctx != null && ctx.isReplay())
                    ? insightsService.getInsights(customerId, ctx.asOf())
                    : insightsService.getInsights(customerId);
        } catch (Exception e) {
            insights = null;
        }

        List<ExplanationItem> reasons = new ArrayList<>();
        List<String> events = new ArrayList<>();

        StringBuilder summary = new StringBuilder();
        summary.append("Client ").append(customer.getFullName());

        if (customer.getSegment() != null) {
            summary.append(" [").append(customer.getSegment()).append("]");
        }
        if (customer.getLoyaltyLevel() != null) {
            summary.append(" (").append(customer.getLoyaltyLevel()).append(")");
        }
        summary.append(" â€” ").append(customer.getActive() ? "actif" : "inactif");

        reasons.add(ExplanationItem.builder()
                .domain("CUSTOMER_BASE")
                .message(String.format("Code: %s, Segment: %s, FidÃ©litÃ©: %s, Actif: %s",
                        customer.getCode(),
                        customer.getSegment() != null ? customer.getSegment() : "N/A",
                        customer.getLoyaltyLevel() != null ? customer.getLoyaltyLevel() : "N/A",
                        customer.getActive() ? "Oui" : "Non"))
                .source("Customer#" + entityId)
                .impact(ImpactLevel.HIGH)
                .build());

        if (insights != null) {
            reasons.add(ExplanationItem.builder()
                    .domain("CUSTOMER_ACTIVITY")
                    .message(String.format("%d facture(s), CA total: %.2f %s, panier moyen: %.2f %s",
                            insights.getTotalInvoices(), insights.getTotalRevenue(),
                            companyConfigService.getCurrency(), insights.getAverageBasket(),
                            companyConfigService.getCurrency()))
                    .source("CustomerInsights")
                    .impact(ImpactLevel.HIGH)
                    .build());

            reasons.add(ExplanationItem.builder()
                    .domain("CUSTOMER_BEHAVIOR")
                    .message(String.format("FrÃ©quence: %.1f achats/mois, %d produit(s) distinct(s)",
                            insights.getPurchaseFrequencyPerMonth(),
                            insights.getTopProducts() != null ? insights.getTopProducts().size() : 0))
                    .source("CustomerInsights")
                    .impact(ImpactLevel.MEDIUM)
                    .build());

            if (insights.getLastPurchaseDate() != null) {
                reasons.add(ExplanationItem.builder()
                        .domain("CUSTOMER_RECENCY")
                        .message("Dernier achat: " + insights.getLastPurchaseDate())
                        .source("InvoiceHistory")
                        .impact(ImpactLevel.MEDIUM)
                        .build());
            }

            if (insights.getFirstPurchaseDate() != null) {
                events.add("Premier achat: " + insights.getFirstPurchaseDate());
            }
            if (insights.getLastPurchaseDate() != null) {
                events.add("Dernier achat: " + insights.getLastPurchaseDate());
            }
            events.add(insights.getTotalInvoices() + " facture(s), " +
                    String.format("%.2f %s", insights.getTotalRevenue(), companyConfigService.getCurrency()));

            if (insights.getComputedSegment() != null) {
                reasons.add(ExplanationItem.builder()
                        .domain("CUSTOMER_SEGMENT")
                        .message(String.format("Segment calculÃ©: %s â€” %s",
                                insights.getComputedSegment().getLabel().name(),
                                insights.getComputedSegment().getSummary()))
                        .source("CustomerSegmentService")
                        .impact(ImpactLevel.MEDIUM)
                        .build());
            }

            List<TopProduct> topProducts = insights.getTopProducts();
            if (topProducts != null && !topProducts.isEmpty()) {
                StringBuilder topMsg = new StringBuilder("Top produits: ");
                for (int i = 0; i < Math.min(3, topProducts.size()); i++) {
                    TopProduct tp = topProducts.get(i);
                    if (i > 0) topMsg.append(", ");
                    topMsg.append(tp.getProductName()).append(" (").append(tp.getCount()).append("x)");
                }
                reasons.add(ExplanationItem.builder()
                        .domain("CUSTOMER_TOP_PRODUCTS")
                        .message(topMsg.toString())
                        .source("InvoiceLines")
                        .impact(ImpactLevel.LOW)
                        .build());
            }
        } else {
            reasons.add(ExplanationItem.builder()
                    .domain("CUSTOMER_ACTIVITY")
                    .message("Aucune facture trouvÃ©e pour ce client")
                    .source("CustomerInsights")
                    .impact(ImpactLevel.LOW)
                    .build());
        }

        return ExplainContext.builder()
                .reasons(reasons)
                .relatedEvents(events)
                .confidence(ConfidenceLevel.HIGH)
                .summary(summary.toString())
                .build();
    }
}
