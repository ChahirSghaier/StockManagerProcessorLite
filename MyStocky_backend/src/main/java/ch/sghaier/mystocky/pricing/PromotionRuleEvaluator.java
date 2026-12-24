package ch.sghaier.mystocky.pricing;

import ch.sghaier.mystocky.domain.entity.PromotionDefinitionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPromotionDefinitionRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class PromotionRuleEvaluator implements PricingRule {

    private final JpaPromotionDefinitionRepository repo;
    private final ObjectMapper objectMapper;

    @Override
    public String ruleId() {
        return "PROMOTION";
    }

    @Override
    public int priority() {
        return 35;
    }

    @Override
    public boolean condition(PricingLine line, PricingContext context) {
        return findFirstMatching(line, context) != null;
    }

    @Override
    public PricingEffect effect(PricingLine line, PricingContext context, PricingDecision current) {
        PromotionDefinitionJpa promo = findFirstMatching(line, context);
        if (promo == null) return null;

        return buildEffect(promo, line, current);
    }

    private PromotionDefinitionJpa findFirstMatching(PricingLine line, PricingContext context) {
        LocalDateTime today = LocalDateTime.now();
        for (PromotionDefinitionJpa p : repo.findActiveAndValid(today)) {
            if (matchesCondition(p, line, context, today)) {
                return p;
            }
        }
        return null;
    }

    private boolean matchesCondition(PromotionDefinitionJpa promo, PricingLine line,
                                      PricingContext context, LocalDateTime today) {
        try {
            if (!isCustomerEligible(promo, context)) return false;

            String ct = promo.getConditionType();
            Map<String, Object> cfg = parseJson(promo.getConditionConfig());

            if ("NONE".equals(ct)) {
                return true;
            }
            if ("MIN_QTY".equals(ct)) {
                double min = doubleVal(cfg.get("minQuantity"));
                return line.getQuantity() != null && line.getQuantity().doubleValue() >= min;
            }
            if ("MIN_TOTAL".equals(ct)) {
                double min = doubleVal(cfg.get("minTotal"));
                BigDecimal total = line.getUnitPrice().multiply(line.getQuantity());
                return total.doubleValue() >= min;
            }
            if ("CATEGORY".equals(ct)) {
                String target = strVal(cfg.get("category"));
                return target != null && target.equals(context.getRuntimeFlags() != null
                        ? context.getRuntimeFlags().get("category_" + line.getProductId()) : null);
            }
            if ("DATE_RANGE".equals(ct)) {
                return (promo.getStartDate() == null || !promo.getStartDate().isAfter(today))
                        && (promo.getEndDate() == null || !promo.getEndDate().isBefore(today));
            }
        } catch (Exception e) {
            log.warn("Failed to evaluate promotion {}: {}", promo.getId(), e.getMessage());
        }
        return false;
    }

    private PricingEffect buildEffect(PromotionDefinitionJpa promo, PricingLine line,
                                      PricingDecision current) {
        String et = promo.getEffectType();
        Map<String, Object> cfg = parseJson(promo.getEffectConfig());
        BigDecimal unitPrice = current.getUnitPrice();
        BigDecimal qty = line.getQuantity();

        if ("PERCENT".equals(et)) {
            double pct = doubleVal(cfg.get("percent"));
            BigDecimal rawTotal = unitPrice.multiply(qty);
            BigDecimal discount = rawTotal.multiply(BigDecimal.valueOf(pct)).divide(BigDecimal.valueOf(100));
            BigDecimal newTotal = rawTotal.subtract(discount);
            BigDecimal newUnitPrice = unitPrice.multiply(
                    BigDecimal.ONE.subtract(BigDecimal.valueOf(pct).divide(BigDecimal.valueOf(100))));

            return new PricingEffect(
                    "PROMOTION_PERCENT",
                    unitPrice, newUnitPrice,
                    "PROMO_" + promo.getId() + ".PERCENT",
                    "Promotion \"" + promo.getName() + "\": -" + pct + "% â†’ "
                            + unitPrice + " â†’ " + newUnitPrice,
                    d -> {
                        d.setUnitPrice(newUnitPrice);
                        d.setTotal(newTotal);
                        d.setRuleCode("PROMO_" + promo.getId());
                    });
        }

        if ("FIXED_AMOUNT".equals(et)) {
            double amount = doubleVal(cfg.get("amount"));
            BigDecimal discount = BigDecimal.valueOf(amount);
            BigDecimal newTotal = unitPrice.multiply(qty).subtract(discount).max(BigDecimal.ZERO);
            BigDecimal newUnitPrice = newTotal.divide(qty, RoundingMode.HALF_UP);

            return new PricingEffect(
                    "PROMOTION_FIXED_AMOUNT",
                    unitPrice, newUnitPrice,
                    "PROMO_" + promo.getId() + ".FIXED_AMOUNT",
                    "Promotion \"" + promo.getName() + "\": -" + amount + " TND â†’ "
                            + unitPrice + " â†’ " + newUnitPrice,
                    d -> {
                        d.setUnitPrice(newUnitPrice);
                        d.setTotal(newTotal);
                        d.setRuleCode("PROMO_" + promo.getId());
                    });
        }

        if ("FIXED_PRICE".equals(et)) {
            double price = doubleVal(cfg.get("price"));
            BigDecimal newUnitPrice = BigDecimal.valueOf(price);
            BigDecimal newTotal = newUnitPrice.multiply(qty);

            return new PricingEffect(
                    "PROMOTION_FIXED_PRICE",
                    unitPrice, newUnitPrice,
                    "PROMO_" + promo.getId() + ".FIXED_PRICE",
                    "Promotion \"" + promo.getName() + "\": fixed price "
                            + unitPrice + " â†’ " + newUnitPrice,
                    d -> {
                        d.setUnitPrice(newUnitPrice);
                        d.setTotal(newTotal);
                        d.setRuleCode("PROMO_" + promo.getId());
                    });
        }

        return null;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> parseJson(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            return objectMapper.readValue(json, Map.class);
        } catch (JsonProcessingException e) {
            log.warn("Failed to parse promotion config JSON: {}", e.getMessage());
            return Map.of();
        }
    }

    private double doubleVal(Object v) {
        if (v instanceof Number) return ((Number) v).doubleValue();
        return 0.0;
    }

    private String strVal(Object v) {
        return v != null ? v.toString() : null;
    }

    private boolean isCustomerEligible(PromotionDefinitionJpa promo, PricingContext context) {
        String segJson = promo.getEligibleSegments();
        String loyJson = promo.getEligibleLoyaltyLevels();
        if ((segJson == null || segJson.isBlank()) && (loyJson == null || loyJson.isBlank())) {
            return true;
        }
        if (context.getCustomer() == null) return true;

        if (segJson != null && !segJson.isBlank()) {
            java.util.List<String> segments = parseJsonStringArray(segJson);
            if (!segments.isEmpty()) {
                String customerSeg = context.getCustomer().getSegment();
                if (customerSeg == null || !segments.contains(customerSeg)) return false;
            }
        }

        if (loyJson != null && !loyJson.isBlank()) {
            java.util.List<String> levels = parseJsonStringArray(loyJson);
            if (!levels.isEmpty()) {
                String customerLoy = context.getCustomer().getLoyaltyLevel();
                if (customerLoy == null || !levels.contains(customerLoy)) return false;
            }
        }

        return true;
    }

    private java.util.List<String> parseJsonStringArray(String json) {
        if (json == null || json.isBlank()) return java.util.List.of();
        try {
            return objectMapper.readValue(json, java.util.List.class);
        } catch (Exception e) {
            log.warn("Failed to parse string array JSON: {}", e.getMessage());
            return java.util.List.of();
        }
    }
}
