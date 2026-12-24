package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.produit.MoneyV2PriceDto;
import ch.sghaier.mystocky.dto.produit.MoneyV2PriceMutationRequest;
import ch.sghaier.mystocky.dto.produit.MoneyV2PricingRequest;
import ch.sghaier.mystocky.dto.produit.MoneyV2PricingResponse;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingCommand;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingResult;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.product.domain.ProductId;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.Optional;

@RestController
@RequestMapping("/api/produits/{productId}/pricing-v2")
@RequiredArgsConstructor
public class MoneyV2ProductPricingController {
    private final MoneyV2ProductPricingUseCase pricingUseCase;
    private final ObjectMapper objectMapper;
    private final CurrencyScalePolicy scalePolicy = CurrencyScalePolicy.v1();

    @GetMapping
    @Intent(IntentType.LOOKUP)
    @PreAuthorize("hasAnyRole('ADMIN', 'AGENT')")
    public ResponseEntity<MoneyV2PricingResponse> read(@PathVariable String productId) {
        boolean admin = isAdmin();
        MoneyV2ProductPricingResult result = admin
                ? pricingUseCase.read(new ProductId(productId))
                : pricingUseCase.readForAgent(new ProductId(productId));
        return ResponseEntity.ok(toResponse(result, admin));
    }

    @PutMapping
    @Intent(IntentType.MUTATION)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<MoneyV2PricingResponse> replace(
            @PathVariable String productId,
            @RequestBody MoneyV2PricingRequest request
    ) {
        PriceMutation<Money> purchase;
        PriceMutation<Money> sale;
        if (request.mutations() == null) {
            if (request.purchaseReferenceHt() == null || request.saleReferenceTtc() == null) {
                throw new IllegalArgumentException("Legacy replacement requires both reference prices");
            }
            purchase = PriceMutation.set(toMoney(request.purchaseReferenceHt(), PriceBasis.HT));
            sale = PriceMutation.set(toMoney(request.saleReferenceTtc(), PriceBasis.TTC));
        } else {
            if (request.mutations().isNull() || !request.mutations().isObject()) {
                throw new IllegalArgumentException("mutations must be a non-null object");
            }
            if (request.purchaseReferenceHt() != null || request.saleReferenceTtc() != null) {
                throw new IllegalArgumentException("Do not mix legacy replacement fields with mutations");
            }
            request.mutations().fieldNames().forEachRemaining(name -> {
                if (!name.equals("purchaseReferenceHt") && !name.equals("saleReferenceTtc")) {
                    throw new IllegalArgumentException("Unknown pricing mutation field: " + name);
                }
            });
            purchase = toMutation(request.mutations().get("purchaseReferenceHt"), PriceBasis.HT);
            sale = toMutation(request.mutations().get("saleReferenceTtc"), PriceBasis.TTC);
        }

        MoneyV2ProductPricingCommand command = new MoneyV2ProductPricingCommand(
                new ProductId(productId), purchase, sale);
        return ResponseEntity.ok(toResponse(pricingUseCase.execute(command), true));
    }

    private PriceMutation<Money> toMutation(JsonNode node, PriceBasis expectedBasis) {
        if (node == null) return PriceMutation.keep();
        if (node.isNull()) {
            throw new IllegalArgumentException("Explicit null is not a pricing mutation; use KEEP, SET, or CLEAR");
        }
        MoneyV2PriceMutationRequest mutation = MoneyV2PriceMutationRequest.parse(node, objectMapper);
        return switch (mutation.operation()) {
            case KEEP -> PriceMutation.keep();
            case CLEAR -> PriceMutation.clear();
            case SET -> PriceMutation.set(toMoney(mutation.value(), expectedBasis));
        };
    }

    private Money toMoney(MoneyV2PriceDto dto, PriceBasis expectedBasis) {
        if (dto == null || dto.amountMinor() == null || !dto.amountMinor().matches("(0|-?[1-9][0-9]*)")) {
            throw new IllegalArgumentException("amountMinor must be a canonical signed int64 decimal string");
        }
        if (dto.currencyCode() == null || !dto.currencyCode().matches("[A-Za-z]{3}")) {
            throw new IllegalArgumentException("currencyCode must be a 3-letter ISO-4217 code");
        }
        if (dto.currencyScale() == null || dto.scalePolicyVersion() == null
                || !CurrencyScalePolicy.V1.equals(dto.scalePolicyVersion())) {
            throw new IllegalArgumentException("Unsupported Money v2 scale policy metadata");
        }
        final long amountMinor;
        final Currency currency;
        try {
            amountMinor = Long.parseLong(dto.amountMinor());
            currency = new Currency(dto.currencyCode());
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Invalid Money v2 amount or currency", exception);
        }
        int expectedScale = scalePolicy.scaleFor(currency);
        if (dto.currencyScale() != expectedScale) {
            throw new IllegalArgumentException("currencyScale does not match the selected scale policy");
        }
        if (!expectedBasis.name().equals(dto.priceBasis())) {
            throw new IllegalArgumentException("Expected price basis " + expectedBasis);
        }
        return new Money(BigDecimal.valueOf(amountMinor, expectedScale), currency, expectedBasis);
    }

    private MoneyV2PricingResponse toResponse(MoneyV2ProductPricingResult result, boolean admin) {
        boolean canonical = result.pricingSchemaVersion() == 2;
        MoneyV2PricingResponse.HistoricalPricingSnapshot legacy = admin
                ? new MoneyV2PricingResponse.HistoricalPricingSnapshot(
                        amountText(result.historicalLegacy().purchasePrice()), "LEGACY_UNKNOWN",
                        amountText(result.historicalLegacy().baseSalePrice()), "LEGACY_UNKNOWN",
                        result.historicalLegacy().currency().code())
                : null;
        MoneyV2PricingResponse.SaleTaxProjection projection = !admin || result.saleTaxProjection() == null ? null
                : new MoneyV2PricingResponse.SaleTaxProjection(
                        toDto(result.saleTaxProjection().saleHt()),
                        result.saleTaxProjection().appliedTaxRate().toPlainString(),
                        result.saleTaxProjection().roundingMode(),
                        result.saleTaxProjection().recalculatedTtcAmount().toPlainString(),
                        result.saleTaxProjection().reproducesReferenceTtc());
        MoneyV2ProductPricingResult.PurchaseTtcProjection purchaseProjection = result.purchaseTtcProjection();
        MoneyV2PricingResponse.PurchaseTaxProjection purchaseTaxProjection = purchaseProjection == null ? null
                : new MoneyV2PricingResponse.PurchaseTaxProjection(purchaseProjection.taxCode(),
                        purchaseProjection.appliedTaxRate().toPlainString(), purchaseProjection.fiscalProfileId(),
                        purchaseProjection.taxEffectiveFrom(), purchaseProjection.taxEffectiveTo(), "EXACT");
        return new MoneyV2PricingResponse(result.pricingSchemaVersion(),
                canonical && admin ? result.pricing().purchasePrice().map(this::toDto).orElse(null) : null,
                canonical && !admin && purchaseProjection != null ? toDto(purchaseProjection.agentTtc()) : null,
                purchaseTaxProjection,
                canonical ? result.pricing().baseSalePrice().map(this::toDto).orElse(null) : null,
                legacy, projection);
    }

    private boolean isAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority())
                        || "ADMIN".equals(authority.getAuthority()));
    }

    private MoneyV2PriceDto toDto(Money money) {
        int scale = scalePolicy.scaleFor(money.currency());
        long amountMinor = money.amount().movePointRight(scale).longValueExact();
        return new MoneyV2PriceDto(Long.toString(amountMinor), money.currency().code(), scale,
                money.priceBasis().name(), scalePolicy.version());
    }

    private String amountText(Optional<Money> value) {
        return value.map(money -> money.amount().toPlainString()).orElse(null);
    }
}
