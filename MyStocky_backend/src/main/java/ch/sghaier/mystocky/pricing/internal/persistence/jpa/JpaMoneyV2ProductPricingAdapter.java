package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.pricing.api.MoneyV2ProductPricingPort;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.pricing.domain.PricingMutation;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceCodec;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceValue;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.services.pricing.PricingDomainService;
import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.Optional;

/** Operational JPA adapter for the product Money v2 columns. */
@Repository
public class JpaMoneyV2ProductPricingAdapter implements MoneyV2ProductPricingPort {
    private final JpaProductRepository products;
    private final MoneyPersistenceCodec codec;

    public JpaMoneyV2ProductPricingAdapter(JpaProductRepository products) {
        this.products = products;
        this.codec = new MoneyPersistenceCodec(CurrencyScalePolicy.v1());
    }

    @Override
    public void lockForPricingUpdate(ProductId productId) {
        if (products.lockProductRowForUpdate(productId.value()) == 0) {
            throw new NotFoundException("Product not found: " + productId.value());
        }
    }

    @Override
    public Optional<Snapshot> findByProductId(ProductId productId) {
        return products.findById(productId.value()).map(this::toSnapshot);
    }

    @Override
    public void save(ProductId productId, PricingMutation mutation,
                     ProductPricing updatedPricing, int expectedSchemaVersion) {
        ProductJpa current = products.findById(productId.value())
                .orElseThrow(() -> new NotFoundException("Product not found: " + productId.value()));
        if (!Integer.valueOf(expectedSchemaVersion).equals(current.getPricingSchemaVersion())) {
            throw new ConflictException("Product pricing changed concurrently; reload and retry");
        }

        MoneyPersistenceValue purchase = mutationValue(
                mutation.purchasePrice(), updatedPricing.purchasePrice().orElse(null), current,
                current.getPrixAchatMinor(), current.getPrixAchatCurrency(), current.getPrixAchatScale(),
                current.getPrixAchatBasis(), current.getPrixAchatScalePolicy());
        MoneyPersistenceValue sale = mutationValue(
                mutation.baseSalePrice(), updatedPricing.baseSalePrice().orElse(null), current,
                current.getPrixVenteMinor(), current.getPrixVenteCurrency(), current.getPrixVenteScale(),
                current.getPrixVenteBasis(), current.getPrixVenteScalePolicy());

        int updated = products.replaceMoneyV2Pricing(productId.value(),
                purchase.amountMinor(), purchase.currencyCode(), purchase.currencyScale(),
                purchase.priceBasis(), purchase.scalePolicyVersion(),
                sale.amountMinor(), sale.currencyCode(), sale.currencyScale(),
                sale.priceBasis(), sale.scalePolicyVersion());
        if (updated != 1) {
            throw new NotFoundException("Product not found: " + productId.value());
        }
    }

    private Snapshot toSnapshot(ProductJpa product) {
        Integer version = product.getPricingSchemaVersion();
        if (version == null || (version != 1 && version != 2)) {
            throw new IllegalStateException("Unsupported product pricing schema version: " + version);
        }

        BigDecimalTax tax = new BigDecimalTax(product.getTauxTva(),
                PricingDomainService.isTaxApplicable(product.getTauxTva()));
        ProductPricing historical = ProductPricing.legacy(product.getDevise(), product.getPrixAchat(),
                product.getPrixVente(), Map.of(), Map.of(), tax.rate(), tax.applicable());
        ProductPricing pricing;
        if (version == 1) {
            pricing = historical;
        } else {
            Currency productCurrency = canonicalProductCurrency(product);
            Money purchase = decode(product.getPrixAchatMinor(), product.getPrixAchatCurrency(),
                    product.getPrixAchatScale(), product.getPrixAchatBasis(), product.getPrixAchatScalePolicy());
            Money sale = decode(product.getPrixVenteMinor(), product.getPrixVenteCurrency(),
                    product.getPrixVenteScale(), product.getPrixVenteBasis(), product.getPrixVenteScalePolicy());
            validateStoredCurrencyAndBasis(purchase, productCurrency, PriceBasis.HT, "purchase");
            validateStoredCurrencyAndBasis(sale, productCurrency, PriceBasis.TTC, "sale");
            pricing = new ProductPricing(productCurrency, Optional.ofNullable(purchase), Optional.ofNullable(sale),
                    Map.of(), Map.of(), tax.rate(), tax.applicable());
        }
        return new Snapshot(version, pricing, historical);
    }

    private MoneyPersistenceValue mutationValue(PriceMutation<Money> mutation, Money updatedValue,
                                                ProductJpa current, Long minor, String currency,
                                                Integer scale, String basis, String policyVersion) {
        if (mutation instanceof PriceMutation.Keep<?>) {
            return new MoneyPersistenceValue(minor, currency, scale, basis, policyVersion);
        }
        if (mutation instanceof PriceMutation.Clear<?>) {
            return MoneyPersistenceValue.absent();
        }
        if (updatedValue == null) {
            throw new IllegalStateException("SET mutation produced no pricing value");
        }
        Currency productCurrency = canonicalProductCurrency(current);
        if (!productCurrency.equals(updatedValue.currency())) {
            throw new IllegalArgumentException("Pricing currency must match ProductJpa.devise");
        }
        return codec.encode(updatedValue);
    }

    private Money decode(Long minor, String currency, Integer scale, String basis, String policyVersion) {
        return codec.decodeNullable(new MoneyPersistenceValue(minor, currency, scale, basis, policyVersion));
    }

    private void validateStoredCurrencyAndBasis(Money value, Currency productCurrency,
                                                PriceBasis expectedBasis, String fieldName) {
        if (value == null) return;
        if (!productCurrency.equals(value.currency())) {
            throw new IllegalStateException("Stored " + fieldName + " currency differs from ProductJpa.devise");
        }
        if (value.priceBasis() != expectedBasis) {
            throw new IllegalStateException("Stored " + fieldName + " price basis is invalid");
        }
    }

    private Currency canonicalProductCurrency(ProductJpa product) {
        try {
            return new Currency(product.getDevise());
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("Product has no valid canonical currency: " + product.getId(), exception);
        }
    }

    private record BigDecimalTax(java.math.BigDecimal rate, boolean applicable) {
    }
}
