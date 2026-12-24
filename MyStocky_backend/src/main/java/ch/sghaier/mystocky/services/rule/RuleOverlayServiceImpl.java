package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import ch.sghaier.mystocky.dto.rule.RuleOverlayContext;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class RuleOverlayServiceImpl implements RuleOverlayService {

    @Override
    public EffectiveUnitRules resolve(ProductUnitHierarchyResponse hierarchy, RuleOverlayContext context) {
        Set<String> allowed = new LinkedHashSet<>(
            hierarchy.getSalesAllowedUnits() != null && !hierarchy.getSalesAllowedUnits().isEmpty()
                ? hierarchy.getSalesAllowedUnits()
                : hierarchy.getAvailableUnits() != null ? hierarchy.getAvailableUnits() : List.of()
        );

        if (allowed.isEmpty() && hierarchy.getBaseUnit() != null) {
            allowed.add(hierarchy.getBaseUnit());
        }

        if (context.clientRestrictedUnits() != null && !context.clientRestrictedUnits().isEmpty()) {
            allowed.retainAll(context.clientRestrictedUnits());
        }

        if (context.channelAllowedUnits() != null && !context.channelAllowedUnits().isEmpty()) {
            allowed.retainAll(context.channelAllowedUnits());
        }

        boolean stockLimited = false;
        if (context.stockByUnit() != null && !context.stockByUnit().isEmpty()) {
            Set<String> availableInStock = context.stockByUnit().entrySet().stream()
                .filter(e -> e.getValue() != null && e.getValue() > 0)
                .map(Map.Entry::getKey)
                .collect(Collectors.toSet());
            if (!availableInStock.isEmpty()) {
                int before = allowed.size();
                allowed.retainAll(availableInStock);
                stockLimited = allowed.size() < before;
            }
        }

        String defaultUnit = resolveDefaultUnit(new ArrayList<>(allowed), hierarchy, context);

        return new EffectiveUnitRules(List.copyOf(allowed), defaultUnit, stockLimited, context.lockedUnit());
    }

    private String resolveDefaultUnit(List<String> allowed, ProductUnitHierarchyResponse hierarchy, RuleOverlayContext context) {
        if (allowed.isEmpty()) {
            throw new IllegalStateException("Aucune unite autorisee apres application des regles contextuelles");
        }

        if (context.clientDefaultUnit() != null && allowed.contains(context.clientDefaultUnit())) {
            return context.clientDefaultUnit();
        }
        if (context.channelDefaultUnit() != null && allowed.contains(context.channelDefaultUnit())) {
            return context.channelDefaultUnit();
        }
        if (hierarchy.getDefaultSaleUnit() != null && allowed.contains(hierarchy.getDefaultSaleUnit())) {
            return hierarchy.getDefaultSaleUnit();
        }

        return allowed.get(0);
    }
}
