package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import ch.sghaier.mystocky.dto.rule.RuleOverlayContext;

public interface RuleOverlayService {
    EffectiveUnitRules resolve(ProductUnitHierarchyResponse hierarchy, RuleOverlayContext context);
}
