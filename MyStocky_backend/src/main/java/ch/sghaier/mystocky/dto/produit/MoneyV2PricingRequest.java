package ch.sghaier.mystocky.dto.produit;

import jakarta.validation.Valid;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.annotation.JsonInclude;

/** Money v2 pricing request. Legacy reference fields remain supported as a complete SET/SET replacement. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record MoneyV2PricingRequest(
        @Valid MoneyV2PriceDto purchaseReferenceHt,
        @Valid MoneyV2PriceDto saleReferenceTtc,
        JsonNode mutations
) {
    public MoneyV2PricingRequest(MoneyV2PriceDto purchaseReferenceHt, MoneyV2PriceDto saleReferenceTtc) {
        this(purchaseReferenceHt, saleReferenceTtc, null);
    }
}
