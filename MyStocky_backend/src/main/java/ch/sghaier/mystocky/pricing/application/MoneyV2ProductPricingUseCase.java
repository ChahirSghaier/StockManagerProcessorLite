package ch.sghaier.mystocky.pricing.application;

import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.pricing.api.MoneyV2ProductPricingPort;
import ch.sghaier.mystocky.pricing.api.PurchaseTaxResolutionPort;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceClearPolicy;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.tax.AuthoritativePurchaseTaxResolver;
import ch.sghaier.mystocky.pricing.domain.tax.ResolvedPurchaseTax;
import ch.sghaier.mystocky.pricing.domain.tax.TaxResolutionException;
import ch.sghaier.mystocky.product.domain.ProductId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Objects;

/** Orchestrates Money v2 mutations without depending on HTTP DTOs or persistence types. */
@Service
public class MoneyV2ProductPricingUseCase {
    private final MoneyV2ProductPricingPort pricing;
    private final PurchaseTaxResolutionPort purchaseTaxes;
    private final AuthoritativePurchaseTaxResolver purchaseTaxResolver;
    private final MoneyCanonicalizer canonicalizer;
    private final PriceClearPolicy clearPolicy;
    private final CurrencyScalePolicy scalePolicy;

    public MoneyV2ProductPricingUseCase(MoneyV2ProductPricingPort pricing,
                                        PurchaseTaxResolutionPort purchaseTaxes) {
        this.pricing = Objects.requireNonNull(pricing, "pricing port is required");
        this.purchaseTaxes = Objects.requireNonNull(purchaseTaxes, "purchase tax port is required");
        this.purchaseTaxResolver = new AuthoritativePurchaseTaxResolver();
        this.scalePolicy = CurrencyScalePolicy.v1();
        this.canonicalizer = new MoneyCanonicalizer(scalePolicy);
        this.clearPolicy = PriceClearPolicy.none();
    }

    @Transactional(readOnly = true)
    public MoneyV2ProductPricingResult read(ProductId productId) {
        Objects.requireNonNull(productId, "productId is required");
        return toResult(find(productId));
    }

    @Transactional(readOnly = true)
    public MoneyV2ProductPricingResult readForAgent(ProductId productId) {
        Objects.requireNonNull(productId, "productId is required");
        MoneyV2ProductPricingPort.Snapshot snapshot = find(productId);
        MoneyV2ProductPricingResult result = toResult(snapshot);
        if (snapshot.pricingSchemaVersion() == 1
                && snapshot.historicalLegacy().purchasePrice().isPresent()) {
            throw new TaxResolutionException(
                    "Historical purchase price has unknown HT/TTC basis; agent TTC projection is unavailable");
        }
        if (snapshot.pricingSchemaVersion() != 2 || snapshot.pricing().purchasePrice().isEmpty()) {
            return result;
        }

        ResolvedPurchaseTax tax = purchaseTaxes.resolvePurchaseTax(productId, LocalDate.now());
        Money purchaseTtc = purchaseTaxResolver.projectAgentPurchaseTtc(
                snapshot.pricing().purchasePrice().orElseThrow(), tax, canonicalizer);
        MoneyV2ProductPricingResult.PurchaseTtcProjection projection =
                new MoneyV2ProductPricingResult.PurchaseTtcProjection(purchaseTtc, tax.taxCode(), tax.rate(),
                        tax.profileId(), tax.effectiveFrom(), tax.effectiveTo());
        return new MoneyV2ProductPricingResult(result.pricingSchemaVersion(), result.pricing(),
                result.historicalLegacy(), result.saleTaxProjection(), projection);
    }

    @Transactional
    public MoneyV2ProductPricingResult execute(MoneyV2ProductPricingCommand command) {
        Objects.requireNonNull(command, "command is required");
        if (!command.hasChanges()) {
            throw new IllegalArgumentException("At least one pricing mutation is required");
        }

        ProductId productId = command.productId();
        pricing.lockForPricingUpdate(productId);
        MoneyV2ProductPricingPort.Snapshot current = find(productId);
        ProductPricing updated = current.pricing().apply(
                command.asDomainMutation(), clearPolicy, canonicalizer);

        // Validation and exact canonicalization complete before the persistence port is invoked.
        pricing.save(productId, command.asDomainMutation(), updated, current.pricingSchemaVersion());
        return toResult(find(productId));
    }

    private MoneyV2ProductPricingPort.Snapshot find(ProductId productId) {
        return pricing.findByProductId(productId)
                .orElseThrow(() -> new NotFoundException("Product not found: " + productId.value()));
    }

    private MoneyV2ProductPricingResult toResult(MoneyV2ProductPricingPort.Snapshot snapshot) {
        return new MoneyV2ProductPricingResult(snapshot.pricingSchemaVersion(), snapshot.pricing(),
                snapshot.historicalLegacy(), projectSaleTtc(snapshot.pricing(), snapshot.pricingSchemaVersion()),
                null);
    }

    /** Preserves the existing sale-TTC to sale-HT projection and its explicit HALF_UP boundary. */
    private MoneyV2ProductPricingResult.SaleTaxProjection projectSaleTtc(ProductPricing pricing, int schemaVersion) {
        if (schemaVersion != 2 || pricing.baseSalePrice().isEmpty()) return null;
        Money saleTtc = pricing.baseSalePrice().orElseThrow();
        if (saleTtc.priceBasis() != PriceBasis.TTC) return null;

        BigDecimal rate = normalizedTaxRate(pricing.taxRate(), pricing.taxApplicable());
        int scale = scalePolicy.scaleFor(saleTtc.currency());
        BigDecimal multiplier = BigDecimal.ONE.add(rate);
        BigDecimal saleHtAmount = saleTtc.amount().divide(multiplier, scale, RoundingMode.HALF_UP);
        Money saleHt = canonicalizer.roundHalfUp(new Money(saleHtAmount, saleTtc.currency(), PriceBasis.HT));
        BigDecimal recalculatedTtc = saleHt.amount().multiply(multiplier).setScale(scale, RoundingMode.HALF_UP);
        return new MoneyV2ProductPricingResult.SaleTaxProjection(saleHt, rate, RoundingMode.HALF_UP.name(),
                recalculatedTtc, recalculatedTtc.compareTo(saleTtc.amount()) == 0);
    }

    private BigDecimal normalizedTaxRate(BigDecimal rate, boolean applicable) {
        if (!applicable) return BigDecimal.ZERO;
        if (rate == null) throw new IllegalStateException("Applicable tax rate is missing");
        if (rate.signum() < 0) throw new IllegalStateException("Stored tax rate cannot be negative");
        return rate.compareTo(BigDecimal.ONE) > 0
                ? rate.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP)
                : rate;
    }
}
