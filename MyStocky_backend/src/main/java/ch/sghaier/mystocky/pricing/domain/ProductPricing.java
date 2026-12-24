package ch.sghaier.mystocky.pricing.domain;

import ch.sghaier.mystocky.product.domain.Unit;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

public record ProductPricing(
        Currency currency,
        Optional<Money> purchasePrice,
        Optional<Money> baseSalePrice,
        Map<Unit, Money> configuredSalePrices,
        Map<Unit, Money> configuredPurchasePrices,
        BigDecimal taxRate,
        boolean taxApplicable
) {
    public ProductPricing {
        if (currency == null) throw new IllegalArgumentException("Currency is required");
        purchasePrice = purchasePrice == null ? Optional.empty() : purchasePrice;
        baseSalePrice = baseSalePrice == null ? Optional.empty() : baseSalePrice;
        configuredSalePrices = configuredSalePrices == null ? Map.of() : Map.copyOf(configuredSalePrices);
        configuredPurchasePrices = configuredPurchasePrices == null ? Map.of() : Map.copyOf(configuredPurchasePrices);
    }

    public static ProductPricing legacy(
            String currencyCode,
            BigDecimal purchasePrice,
            BigDecimal baseSalePrice,
            Map<Unit, BigDecimal> salePrices,
            Map<Unit, BigDecimal> purchasePrices,
            BigDecimal taxRate,
            boolean taxApplicable
    ) {
        Currency currency = Currency.fromLegacy(currencyCode);
        return new ProductPricing(currency, money(purchasePrice, currency), money(baseSalePrice, currency),
                toMoneyMap(salePrices, currency), toMoneyMap(purchasePrices, currency), taxRate, taxApplicable);
    }

    public ProductPricing apply(PricingChange change) {
        if (change == null || !change.hasAnyField()) {
            throw new IllegalArgumentException("Au moins un champ pricing doit etre fourni");
        }
        Currency effectiveCurrency = resolveCurrency(change.currencyCode());
        Optional<Money> nextPurchase = purchasePrice;
        Optional<Money> nextSale = baseSalePrice;
        if (change.purchasePrice() != null) {
            validateNonNegative(change.purchasePrice(), "Le prix d'achat ne peut pas etre negatif");
            nextPurchase = money(change.purchasePrice(), effectiveCurrency);
        }
        if (change.salePrice() != null) {
            validateNonNegative(change.salePrice(), "Le prix de vente ne peut pas etre negatif");
            nextSale = money(change.salePrice(), effectiveCurrency);
        }

        boolean nextTaxApplicable = change.taxApplicable() != null ? change.taxApplicable() : taxApplicable;
        BigDecimal requestedRate = change.taxRate() != null ? change.taxRate() : taxRate;
        BigDecimal nextTaxRate = normalizeRate(requestedRate, nextTaxApplicable);
        return new ProductPricing(effectiveCurrency, reCurrency(nextPurchase, effectiveCurrency),
                reCurrency(nextSale, effectiveCurrency), reCurrency(configuredSalePrices, effectiveCurrency),
                reCurrency(configuredPurchasePrices, effectiveCurrency), nextTaxRate, nextTaxApplicable);
    }

    public ProductPricing withConfiguredUnitPrices(
            Unit baseUnit,
            Map<Unit, BigDecimal> salePrices,
            Map<Unit, BigDecimal> purchasePrices
    ) {
        Map<Unit, BigDecimal> sales = new LinkedHashMap<>(salePrices == null ? Map.of() : salePrices);
        sales.remove(baseUnit);
        return new ProductPricing(currency, purchasePrice, baseSalePrice, toMoneyMap(sales, currency),
                toMoneyMap(purchasePrices, currency), taxRate, taxApplicable);
    }

    /** Applies an explicit domain mutation without promoting or rewriting kept legacy prices. */
    public ProductPricing apply(PricingMutation change, PriceClearPolicy clearPolicy,
                                MoneyCanonicalizer canonicalizer) {
        if (change == null || !change.hasChanges()) {
            throw new IllegalArgumentException("Au moins une intention pricing doit etre fournie");
        }
        if (clearPolicy == null || canonicalizer == null) {
            throw new IllegalArgumentException("Clear policy et Money canonicalizer sont requis");
        }

        Optional<Money> nextPurchase = applyBasePrice(change.purchasePrice(), purchasePrice,
                PriceField.PURCHASE_BASE, PriceBasis.HT, clearPolicy, canonicalizer);
        Optional<Money> nextSale = applyBasePrice(change.baseSalePrice(), baseSalePrice,
                PriceField.SALE_BASE, PriceBasis.TTC, clearPolicy, canonicalizer);
        Map<Unit, Money> nextPurchaseUnits = applyUnitPrices(configuredPurchasePrices,
                change.configuredPurchasePrices(), PriceField.PURCHASE_UNIT, PriceBasis.HT,
                clearPolicy, canonicalizer);
        Map<Unit, Money> nextSaleUnits = applyUnitPrices(configuredSalePrices,
                change.configuredSalePrices(), PriceField.SALE_UNIT, PriceBasis.TTC,
                clearPolicy, canonicalizer);

        return new ProductPricing(currency, nextPurchase, nextSale, nextSaleUnits, nextPurchaseUnits,
                taxRate, taxApplicable);
    }

    private Optional<Money> applyBasePrice(PriceMutation<Money> mutation, Optional<Money> current,
                                          PriceField field, PriceBasis expectedBasis,
                                          PriceClearPolicy clearPolicy, MoneyCanonicalizer canonicalizer) {
        if (mutation instanceof PriceMutation.Keep<?>) return current;
        if (mutation instanceof PriceMutation.Clear<?>) {
            requireClearAllowed(field, clearPolicy);
            return Optional.empty();
        }
        Money value = canonicalPrice(((PriceMutation.SetValue<Money>) mutation).value(), expectedBasis, canonicalizer);
        return Optional.of(value);
    }

    private Map<Unit, Money> applyUnitPrices(Map<Unit, Money> current,
                                            Map<Unit, PriceMutation<Money>> changes,
                                            PriceField field, PriceBasis expectedBasis,
                                            PriceClearPolicy clearPolicy, MoneyCanonicalizer canonicalizer) {
        Map<Unit, Money> next = new LinkedHashMap<>(current);
        changes.forEach((unit, mutation) -> {
            if (mutation instanceof PriceMutation.Keep<?>) return;
            if (mutation instanceof PriceMutation.Clear<?>) {
                requireClearAllowed(field, clearPolicy);
                next.remove(unit);
                return;
            }
            Money value = canonicalPrice(((PriceMutation.SetValue<Money>) mutation).value(), expectedBasis, canonicalizer);
            next.put(unit, value);
        });
        return Map.copyOf(next);
    }

    private void requireClearAllowed(PriceField field, PriceClearPolicy clearPolicy) {
        if (!clearPolicy.allows(field)) {
            throw new IllegalArgumentException("CLEAR n'est pas autorise pour le champ pricing " + field);
        }
    }

    private Money canonicalPrice(Money value, PriceBasis expectedBasis, MoneyCanonicalizer canonicalizer) {
        if (!currency.equals(value.currency())) {
            throw new IllegalArgumentException("Un prix ne peut pas etre reutilise sous une autre devise");
        }
        if (value.priceBasis() != expectedBasis) {
            throw new IllegalArgumentException("Base de prix invalide; attendu " + expectedBasis);
        }
        if (value.amount().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Un prix ne peut pas etre negatif");
        }
        return canonicalizer.canonicalizeExact(value);
    }

    private Currency resolveCurrency(String requestedCode) {
        if (requestedCode == null || requestedCode.isBlank()) return currency;
        Currency requested = new Currency(requestedCode);
        if (requested.equals(currency)) return currency;
        if (hasAnyPrice() || !Currency.UNKNOWN_CODE.equals(currency.code())) {
            throw new IllegalArgumentException("Un changement de devise exige une conversion explicite; aucun montant n'a ete modifie");
        }
        return requested;
    }

    private boolean hasAnyPrice() {
        return purchasePrice.isPresent() || baseSalePrice.isPresent()
                || !configuredSalePrices.isEmpty() || !configuredPurchasePrices.isEmpty();
    }

    private static void validateNonNegative(BigDecimal amount, String message) {
        if (amount.compareTo(BigDecimal.ZERO) < 0) throw new IllegalArgumentException(message);
    }

    private static BigDecimal normalizeRate(BigDecimal rate, boolean applicable) {
        if (!applicable) return BigDecimal.ZERO;
        if (rate == null) return null;
        if (rate.compareTo(BigDecimal.ZERO) < 0) throw new IllegalArgumentException("Le taux TVA ne peut pas etre negatif");
        return rate.compareTo(BigDecimal.ONE) > 0
                ? rate.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP)
                : rate;
    }

    private static Optional<Money> money(BigDecimal amount, Currency currency) {
        return amount == null ? Optional.empty() : Optional.of(new Money(amount, currency, PriceBasis.LEGACY_UNKNOWN));
    }

    private static Map<Unit, Money> toMoneyMap(Map<Unit, BigDecimal> amounts, Currency currency) {
        if (amounts == null || amounts.isEmpty()) return Map.of();
        Map<Unit, Money> result = new LinkedHashMap<>();
        amounts.forEach((unit, amount) -> {
            if (unit != null && amount != null) result.put(unit, new Money(amount, currency, PriceBasis.LEGACY_UNKNOWN));
        });
        return result;
    }

    private static Optional<Money> reCurrency(Optional<Money> money, Currency currency) {
        return money.map(value -> new Money(value.amount(), currency, value.priceBasis()));
    }

    private static Map<Unit, Money> reCurrency(Map<Unit, Money> values, Currency currency) {
        Map<Unit, Money> result = new LinkedHashMap<>();
        values.forEach((unit, money) -> result.put(unit, new Money(money.amount(), currency, money.priceBasis())));
        return result;
    }
}
