package ch.sghaier.mystocky.pricing.application;

import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.pricing.domain.PricingMutation;
import ch.sghaier.mystocky.product.domain.ProductId;

import java.util.Map;
import java.util.Objects;

/** Application command for the two base reference prices. Unit tariffs remain a separate workflow. */
public record MoneyV2ProductPricingCommand(
        ProductId productId,
        PriceMutation<Money> purchasePrice,
        PriceMutation<Money> salePrice
) {
    public MoneyV2ProductPricingCommand {
        Objects.requireNonNull(productId, "productId is required");
        purchasePrice = purchasePrice == null ? PriceMutation.keep() : purchasePrice;
        salePrice = salePrice == null ? PriceMutation.keep() : salePrice;
    }

    public boolean hasChanges() {
        return !(purchasePrice instanceof PriceMutation.Keep<?>)
                || !(salePrice instanceof PriceMutation.Keep<?>);
    }

    public PricingMutation asDomainMutation() {
        return new PricingMutation(purchasePrice, salePrice, Map.of(), Map.of());
    }
}
