package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import ch.sghaier.mystocky.dto.rule.PricingRules;
import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class DefaultPricingOverlay implements PricingOverlay {

    @Override
    public PricingRules apply(ProductContextBuilder builder) {
        ProductUnitHierarchyResponse hierarchy = builder.getHierarchy();
        EffectiveUnitRules unitRules = builder.unit().getRules();
        String defaultUnit = unitRules != null ? unitRules.defaultUnit() : hierarchy.getDefaultSaleUnit();

        Map<String, BigDecimal> unitPrices = new LinkedHashMap<>(
                hierarchy.getSalePrices() != null ? hierarchy.getSalePrices() : Map.of()
        );
        BigDecimal basePrice = defaultUnit != null ? unitPrices.get(defaultUnit) : null;

        String pricingSource = "PRODUCT";
        BigDecimal overriddenPrice = null;

        String clientId = builder.getContext().clientId();
        if (clientId != null) {
            BigDecimal clientPrice = resolveClientPrice(clientId, defaultUnit);
            if (clientPrice != null) {
                overriddenPrice = clientPrice;
                pricingSource = "CLIENT";
            }
        }

        if (pricingSource.equals("PRODUCT")) {
            String channel = builder.getContext().channel();
            BigDecimal channelPrice = resolveChannelPrice(channel, defaultUnit);
            if (channelPrice != null) {
                overriddenPrice = channelPrice;
                pricingSource = "CHANNEL";
            }
        }

        BigDecimal finalUnitPrice = overriddenPrice != null ? overriddenPrice : basePrice;
        PricingRules rules = new PricingRules(unitPrices, defaultUnit, finalUnitPrice, pricingSource);
        builder.pricing().setRules(rules);
        builder.trace("DefaultPricingOverlay", "source=" + pricingSource + " default=" + defaultUnit + " price=" + finalUnitPrice);
        return rules;
    }

    protected BigDecimal resolveClientPrice(String clientId, String unit) {
        return null;
    }

    protected BigDecimal resolveChannelPrice(String channel, String unit) {
        return null;
    }
}
