package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.rule.*;
import ch.sghaier.mystocky.services.IProduitService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
@RequiredArgsConstructor
public class ProductContextResolver {

    private final IProduitService produitService;
    private final UnitOverlay unitOverlay;
    private final PricingOverlay pricingOverlay;
    private final DiscountOverlay discountOverlay;
    private final StockOverlay stockOverlay;
    private final ChannelProfileResolver channelProfileResolver;
    private final ClientProfileResolver clientProfileResolver;

    private RuleOverlayContext buildContext(String clientId, String channel, Map<String, Integer> stockByUnit) {
        ClientProfile client = clientProfileResolver.resolve(clientId);
        ChannelProfile channelProfile = channelProfileResolver.resolve(channel);

        boolean lockedUnit = (client != null && client.lockedUnit()) || channelProfile.lockedUnit();

        return RuleOverlayContext.builder()
                .clientId(clientId)
                .channel(channelProfile.name())
                .clientRestrictedUnits(client != null ? client.restrictedUnits() : null)
                .clientDefaultUnit(client != null ? client.defaultUnit() : null)
                .channelAllowedUnits(channelProfile.allowedUnits())
                .channelDefaultUnit(channelProfile.defaultUnit())
                .lockedUnit(lockedUnit)
                .stockByUnit(stockByUnit)
                .build();
    }

    public ProductContext resolveFull(String productId, String clientId, String channel, Map<String, Integer> stockByUnit) {
        ProductUnitHierarchyResponse hierarchy = produitService.getUnitHierarchy(productId);
        RuleOverlayContext context = buildContext(clientId, channel, stockByUnit);
        ProductContextBuilder builder = new ProductContextBuilder(hierarchy, context, productId);

        unitOverlay.apply(builder);
        builder.snapshot(1, "UnitOverlay");

        stockOverlay.apply(builder);
        builder.snapshot(2, "StockOverlay");

        pricingOverlay.apply(builder);
        builder.snapshot(3, "PricingOverlay");

        discountOverlay.apply(builder);
        builder.snapshot(4, "DiscountOverlay");

        return builder.build();
    }

    public EffectiveUnitRules resolve(String productId, String clientId, String channel, Map<String, Integer> stockByUnit) {
        return resolveFull(productId, clientId, channel, stockByUnit).unitRules();
    }

    public EffectiveUnitRules resolve(String productId) {
        return resolve(productId, null, null, null);
    }
}
