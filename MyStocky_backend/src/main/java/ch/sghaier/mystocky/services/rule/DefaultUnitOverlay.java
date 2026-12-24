package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class DefaultUnitOverlay implements UnitOverlay {

    private final RuleOverlayService ruleOverlayService;

    @Override
    public EffectiveUnitRules apply(ProductContextBuilder builder) {
        EffectiveUnitRules rules = ruleOverlayService.resolve(builder.getHierarchy(), builder.getContext());
        builder.unit().setRules(rules);
        builder.trace("DefaultUnitOverlay", "allowed=" + rules.allowedUnits() + " default=" + rules.defaultUnit());
        return rules;
    }
}
