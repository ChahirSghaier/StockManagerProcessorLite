package ch.sghaier.mystocky.dto.rule;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;

public record ProductContext(
    ProductUnitHierarchyResponse hierarchy,
    EffectiveUnitRules unitRules,
    PricingRules pricingRules,
    DiscountRules discountRules,
    StockRules stockRules
) {}
