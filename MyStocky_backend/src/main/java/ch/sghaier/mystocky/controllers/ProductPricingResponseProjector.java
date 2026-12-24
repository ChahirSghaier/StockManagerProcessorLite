package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.InvoiceProductContextResponse;
import ch.sghaier.mystocky.dto.produit.MoneyV2PriceDto;
import ch.sghaier.mystocky.dto.produit.MoneyV2PricingResponse;
import ch.sghaier.mystocky.dto.produit.PricingInfoResponse;
import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationProductQuantityResponse;
import ch.sghaier.mystocky.dto.produit.ProduitListResponse;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.exception.BusinessException;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingResult;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.function.Function;

/** Role-aware HTTP projection for product readers; never exposes an agent's purchase HT reference. */
@Component
public class ProductPricingResponseProjector {
    private static final String AVAILABLE = "AVAILABLE";
    private static final String ABSENT = "ABSENT";
    private static final String LEGACY_BASIS_UNKNOWN = "LEGACY_BASIS_UNKNOWN";
    private static final String TAX_CONFIGURATION_UNAVAILABLE = "TAX_CONFIGURATION_UNAVAILABLE";

    private final MoneyV2ProductPricingUseCase pricingUseCase;
    private final ProductUnitPricingUseCase unitPricingUseCase;
    private final CurrencyScalePolicy scalePolicy = CurrencyScalePolicy.v1();

    public ProductPricingResponseProjector(MoneyV2ProductPricingUseCase pricingUseCase,
                                           ProductUnitPricingUseCase unitPricingUseCase) {
        this.pricingUseCase = Objects.requireNonNull(pricingUseCase, "pricingUseCase is required");
        this.unitPricingUseCase = Objects.requireNonNull(unitPricingUseCase, "unitPricingUseCase is required");
    }

    public ProduitResponse forCurrentActor(ProduitResponse response) {
        if (response == null || isAdmin()) return response;
        response.setPricing(projectPurchasePricing(response.getId(), response.getPricing()));
        response.setPurchaseReferences(List.of());
        if (response.getUnitHierarchy() != null) {
            projectUnitPurchasePrices(response.getUnitHierarchy(), response.getId());
        }
        return response;
    }

    public ProduitListResponse forCurrentActor(ProduitListResponse response) {
        if (response == null || isAdmin()) return response;
        response.setPricing(projectPurchasePricing(response.getId(), response.getPricing()));
        return response;
    }

    public InvoiceProductContextResponse forCurrentActor(InvoiceProductContextResponse response) {
        if (response == null || isAdmin()) return response;
        response.setPricing(projectPurchasePricing(response.getId(), response.getPricing()));
        response.setPurchaseReferences(List.of());
        if (response.getUnitHierarchy() != null) {
            projectUnitPurchasePrices(response.getUnitHierarchy(), response.getId());
        }
        return response;
    }

    public ProductUnitHierarchyResponse forCurrentActor(ProductUnitHierarchyResponse response, String productId) {
        if (response == null || isAdmin()) return response;
        projectUnitPurchasePrices(response, productId);
        return response;
    }

    private void projectUnitPurchasePrices(ProductUnitHierarchyResponse response, String productId) {
        Map<String, BigDecimal> current = response.getPurchasePrices() == null ? Map.of() : response.getPurchasePrices();
        response.setPurchasePrices(Map.of());
        response.setPurchasePriceMoneyByUnit(Map.of());
        if (!Integer.valueOf(2).equals(response.getUnitPricingSchemaVersion())) {
            response.setPurchasePricesStatus(current.isEmpty() ? ABSENT : LEGACY_BASIS_UNKNOWN);
            return;
        }
        try {
            Map<Unit, Money> projected = unitPricingUseCase.projectAgentPurchaseTtc(
                    new ProductId(productId), LocalDate.now());
            Map<String, BigDecimal> amounts = new LinkedHashMap<>();
            Map<String, MoneyV2PriceDto> exact = new LinkedHashMap<>();
            projected.forEach((unit, money) -> {
                amounts.put(unit.code(), money.amount());
                exact.put(unit.code(), toDto(money));
            });
            response.setPurchasePrices(Map.copyOf(amounts));
            response.setPurchasePriceMoneyByUnit(Map.copyOf(exact));
            response.setPurchasePricesStatus(amounts.isEmpty() ? ABSENT : AVAILABLE);
        } catch (BusinessException | IllegalArgumentException exception) {
            response.setPurchasePricesStatus(TAX_CONFIGURATION_UNAVAILABLE);
        }
    }

    public StockLocationProductQuantityResponse forCurrentActor(StockLocationProductQuantityResponse response) {
        if (response == null || isAdmin()) return response;
        response.setPurchaseReferences(List.of());
        return response;
    }

    public <T> PagedResponse<T> forCurrentActor(PagedResponse<T> page, Function<T, T> projection) {
        if (page == null || isAdmin() || page.getContent() == null) return page;
        page.setContent(page.getContent().stream().map(projection).toList());
        return page;
    }

    private PricingInfoResponse projectPurchasePricing(String productId, PricingInfoResponse source) {
        if (source == null) return null;

        Integer version = source.getPricingSchemaVersion();
        if (!Integer.valueOf(2).equals(version)) {
            boolean legacyPurchaseExists = source.getPrixAchat() != null || source.getPrixAchatHt() != null;
            return safeAgentPricing(source, null, null,
                    legacyPurchaseExists ? LEGACY_BASIS_UNKNOWN : ABSENT);
        }

        MoneyV2ProductPricingResult result;
        try {
            result = pricingUseCase.readForAgent(new ProductId(productId));
        } catch (BusinessException exception) {
            // Product details remain readable; the response explicitly reports that no TTC projection was made.
            return safeAgentPricing(source, null, null, TAX_CONFIGURATION_UNAVAILABLE);
        }

        MoneyV2ProductPricingResult.PurchaseTtcProjection projection = result.purchaseTtcProjection();
        if (projection == null) {
            return safeAgentPricing(source, null, null, ABSENT);
        }
        MoneyV2PricingResponse.PurchaseTaxProjection tax = new MoneyV2PricingResponse.PurchaseTaxProjection(
                projection.taxCode(), projection.appliedTaxRate().toPlainString(), projection.fiscalProfileId(),
                projection.taxEffectiveFrom(), projection.taxEffectiveTo(), "EXACT");
        return safeAgentPricing(source, toDto(projection.agentTtc()), tax, AVAILABLE);
    }

    private PricingInfoResponse safeAgentPricing(
            PricingInfoResponse source,
            MoneyV2PriceDto purchaseTtc,
            MoneyV2PricingResponse.PurchaseTaxProjection tax,
            String status
    ) {
        return PricingInfoResponse.builder()
                .prixVenteTaxe(source.getPrixVenteTaxe())
                .tvaApplicable(source.getTvaApplicable())
                .tauxTva(source.getTauxTva())
                .taxCode(source.getTaxCode())
                .taxName(source.getTaxName())
                .devise(source.getDevise())
                .dateLastUpdate(source.getDateLastUpdate())
                .pricingSchemaVersion(source.getPricingSchemaVersion())
                .purchaseAgentTtc(purchaseTtc)
                .purchaseAgentTtcStatus(status)
                .purchaseTaxProjection(tax)
                .saleReferenceTtc(source.getSaleReferenceTtc())
                .build();
    }

    private MoneyV2PriceDto toDto(Money money) {
        int scale = scalePolicy.scaleFor(money.currency());
        long amountMinor = money.amount().movePointRight(scale).longValueExact();
        return new MoneyV2PriceDto(Long.toString(amountMinor), money.currency().code(), scale,
                money.priceBasis().name(), scalePolicy.version());
    }

    private boolean isAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority())
                        || "ADMIN".equals(authority.getAuthority()));
    }
}
