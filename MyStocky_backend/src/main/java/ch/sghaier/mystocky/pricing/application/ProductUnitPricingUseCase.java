package ch.sghaier.mystocky.pricing.application;

import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.pricing.api.MoneyV2ProductPricingPort;
import ch.sghaier.mystocky.pricing.api.ProductUnitPricingPort;
import ch.sghaier.mystocky.pricing.api.PurchaseTaxResolutionPort;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.ProductUnitPricing;
import ch.sghaier.mystocky.pricing.domain.tax.AuthoritativePurchaseTaxResolver;
import ch.sghaier.mystocky.pricing.domain.tax.ResolvedPurchaseTax;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/** Application rules for exact, versioned prices of additional product units. */
@Service
public class ProductUnitPricingUseCase {
    private final ProductUnitPricingPort unitPrices;
    private final MoneyV2ProductPricingPort basePrices;
    private final PurchaseTaxResolutionPort purchaseTaxes;
    private final CurrencyScalePolicy scalePolicy = CurrencyScalePolicy.v1();
    private final MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(scalePolicy);
    private final AuthoritativePurchaseTaxResolver taxResolver = new AuthoritativePurchaseTaxResolver();

    public ProductUnitPricingUseCase(ProductUnitPricingPort unitPrices,
                                     MoneyV2ProductPricingPort basePrices,
                                     PurchaseTaxResolutionPort purchaseTaxes) {
        this.unitPrices = Objects.requireNonNull(unitPrices, "unit pricing port is required");
        this.basePrices = Objects.requireNonNull(basePrices, "base pricing port is required");
        this.purchaseTaxes = Objects.requireNonNull(purchaseTaxes, "purchase tax port is required");
    }

    @Transactional(readOnly = true)
    public ProductUnitPricingPort.Snapshot read(ProductId productId) {
        return find(productId);
    }

    @Transactional
    public void initializeNewProduct(ProductId productId, String baseUnit,
                                     Map<String, BigDecimal> salePrices,
                                     Map<String, BigDecimal> purchasePrices) {
        ProductUnitPricingPort.Snapshot current = find(productId);
        if (current.schemaVersion() != 2) {
            throw new IllegalStateException("New Money v2 products must initialize unit pricing as schema v2");
        }
        replace(productId, baseUnit, salePrices, purchasePrices, true);
    }

    /**
     * Replaces the complete additional-unit price set. A v1 product can enter v2 only through
     * an explicit administrator qualification action; legacy JSON values are never copied here.
     */
    @Transactional
    public void replace(ProductId productId, String baseUnit, Map<String, BigDecimal> salePrices,
                        Map<String, BigDecimal> purchasePrices, boolean explicitLegacyQualification) {
        ProductUnitPricingPort.Snapshot current = find(productId);
        if (current.schemaVersion() == 1 && !explicitLegacyQualification) {
            throw new IllegalStateException("Qualifying legacy unit prices as Money v2 requires explicit confirmation");
        }
        ProductUnitPricing pricing = canonicalPricing(productId, baseUnit, salePrices, purchasePrices, current.currency());
        unitPrices.replaceV2(productId, pricing);
    }

    @Transactional(readOnly = true)
    public Map<Unit, Money> projectAgentPurchaseTtc(ProductId productId, LocalDate businessDate) {
        ProductUnitPricingPort.Snapshot snapshot = find(productId);
        if (snapshot.schemaVersion() != 2) return Map.of();
        MoneyV2ProductPricingPort.Snapshot base = basePrices.findByProductId(productId)
                .orElseThrow(() -> new NotFoundException("Product not found: " + productId.value()));
        Money basePurchase = base.pricingSchemaVersion() == 2
                ? base.pricing().purchasePrice().orElse(null) : null;
        if (snapshot.purchasePrices().isEmpty() && basePurchase == null) return Map.of();

        ResolvedPurchaseTax tax = purchaseTaxes.resolvePurchaseTax(productId, businessDate);
        Map<Unit, Money> projection = new LinkedHashMap<>();
        snapshot.purchasePrices().forEach((unit, ht) -> projection.put(unit,
                taxResolver.projectAgentPurchaseTtc(ht, tax, canonicalizer)));
        if (basePurchase != null) {
            projection.put(new Unit(UnitNormalizer.normalize(snapshot.baseUnit())),
                    taxResolver.projectAgentPurchaseTtc(basePurchase, tax, canonicalizer));
        }
        return Map.copyOf(projection);
    }

    private ProductUnitPricing canonicalPricing(ProductId productId, String baseUnitCode,
                                                  Map<String, BigDecimal> salePrices,
                                                  Map<String, BigDecimal> purchasePrices,
                                                  Currency currency) {
        Unit baseUnit = new Unit(UnitNormalizer.normalize(baseUnitCode));
        MoneyV2ProductPricingPort.Snapshot base = basePrices.findByProductId(productId)
                .orElseThrow(() -> new NotFoundException("Product not found: " + productId.value()));
        Money saleBase = base.pricingSchemaVersion() == 2
                ? base.pricing().baseSalePrice().orElse(null) : null;
        Money purchaseBase = base.pricingSchemaVersion() == 2
                ? base.pricing().purchasePrice().orElse(null) : null;

        Map<Unit, Money> sales = canonicalMap(salePrices, currency, PriceBasis.TTC, baseUnit, saleBase, "sale");
        Map<Unit, Money> purchases = canonicalMap(purchasePrices, currency, PriceBasis.HT,
                baseUnit, purchaseBase, "purchase");
        return new ProductUnitPricing(currency, sales, purchases);
    }

    private Map<Unit, Money> canonicalMap(Map<String, BigDecimal> source, Currency currency,
                                          PriceBasis basis, Unit baseUnit, Money basePrice, String family) {
        Map<Unit, Money> result = new LinkedHashMap<>();
        if (source == null) return result;
        source.forEach((rawUnit, amount) -> {
            if (rawUnit == null || rawUnit.isBlank() || amount == null) return;
            Unit unit = new Unit(UnitNormalizer.normalize(rawUnit));
            if (unit.equals(baseUnit)) {
                if (basePrice == null || !currency.equals(basePrice.currency())
                        || amount.compareTo(basePrice.amount()) != 0) {
                    throw new IllegalArgumentException("Base-unit " + family
                            + " price must come only from Money v2 base pricing");
                }
                return;
            }
            Money canonical = canonicalizer.canonicalizeExact(new Money(amount, currency, basis));
            if (result.put(unit, canonical) != null) {
                throw new IllegalArgumentException("Duplicate normalized " + family + " unit: " + unit.code());
            }
        });
        return Map.copyOf(result);
    }

    private ProductUnitPricingPort.Snapshot find(ProductId productId) {
        Objects.requireNonNull(productId, "productId is required");
        return unitPrices.findByProductId(productId)
                .orElseThrow(() -> new NotFoundException("Product not found: " + productId.value()));
    }
}
