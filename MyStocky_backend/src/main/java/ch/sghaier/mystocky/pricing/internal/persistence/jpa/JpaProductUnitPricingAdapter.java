package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.ProductUnitPriceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitPriceRepository;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.pricing.api.ProductUnitPricingPort;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.ProductUnitPricing;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceCodec;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceValue;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
public class JpaProductUnitPricingAdapter implements ProductUnitPricingPort {
    private final JpaProductRepository products;
    private final JpaProductUnitPriceRepository unitPrices;
    private final MoneyPersistenceCodec codec = new MoneyPersistenceCodec(CurrencyScalePolicy.v1());

    public JpaProductUnitPricingAdapter(JpaProductRepository products,
                                        JpaProductUnitPriceRepository unitPrices) {
        this.products = products;
        this.unitPrices = unitPrices;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Snapshot> findByProductId(ProductId productId) {
        return products.findById(productId.value()).map(product -> toSnapshot(product,
                unitPrices.findAllByProductIdOrderByUnitCodeAscPriceKindAsc(productId.value())));
    }

    @Override
    @Transactional
    public void replaceV2(ProductId productId, ProductUnitPricing pricing) {
        // Encode and validate every row before taking the write lock or deleting existing rows.
        List<ProductUnitPriceJpa> replacement = encodeRows(productId, pricing);
        if (products.lockProductRowForUpdate(productId.value()) == 0) {
            throw new NotFoundException("Product not found: " + productId.value());
        }
        ProductJpa product = products.findById(productId.value())
                .orElseThrow(() -> new NotFoundException("Product not found: " + productId.value()));
        Currency productCurrency = canonicalProductCurrency(product);
        if (!productCurrency.equals(pricing.currency())) {
            throw new IllegalArgumentException("Unit pricing currency must match ProductJpa.devise");
        }

        product.setUnitPricingSchemaVersion(2);
        products.saveAndFlush(product);
        unitPrices.deleteAllByProductId(productId.value());
        if (!replacement.isEmpty()) unitPrices.saveAllAndFlush(replacement);
    }

    private List<ProductUnitPriceJpa> encodeRows(ProductId productId, ProductUnitPricing pricing) {
        List<ProductUnitPriceJpa> rows = new ArrayList<>();
        pricing.salePrices().forEach((unit, money) -> rows.add(row(productId, unit, "SALE", money)));
        pricing.purchasePrices().forEach((unit, money) -> rows.add(row(productId, unit, "PURCHASE", money)));
        return rows;
    }

    private ProductUnitPriceJpa row(ProductId productId, Unit unit, String kind, Money money) {
        MoneyPersistenceValue value = codec.encode(money);
        ProductUnitPriceJpa row = new ProductUnitPriceJpa();
        row.setId(UUID.randomUUID().toString());
        row.setProductId(productId.value());
        row.setUnitCode(unit.code());
        row.setPriceKind(kind);
        row.setAmountMinor(value.amountMinor());
        row.setCurrencyCode(value.currencyCode());
        row.setCurrencyScale(value.currencyScale());
        row.setPriceBasis(value.priceBasis());
        row.setScalePolicyVersion(value.scalePolicyVersion());
        return row;
    }

    private Snapshot toSnapshot(ProductJpa product, List<ProductUnitPriceJpa> rows) {
        int schemaVersion = product.getUnitPricingSchemaVersion() == null
                ? 1 : product.getUnitPricingSchemaVersion();
        Currency currency = Currency.fromLegacy(product.getDevise());
        int productPricingVersion = product.getPricingSchemaVersion() == null ? 1 : product.getPricingSchemaVersion();
        String baseUnit = product.getBaseUnit() == null || product.getBaseUnit().isBlank()
                ? "piece" : product.getBaseUnit();
        if (schemaVersion == 1) return new Snapshot(1, productPricingVersion, baseUnit, currency, Map.of(), Map.of());
        if (schemaVersion != 2) throw new IllegalStateException("Unsupported unit pricing schema version: " + schemaVersion);

        Currency canonicalCurrency = canonicalProductCurrency(product);
        Map<Unit, Money> sales = new LinkedHashMap<>();
        Map<Unit, Money> purchases = new LinkedHashMap<>();
        for (ProductUnitPriceJpa row : rows) {
            Money money = codec.decode(new MoneyPersistenceValue(row.getAmountMinor(), row.getCurrencyCode(),
                    row.getCurrencyScale(), row.getPriceBasis(), row.getScalePolicyVersion()));
            if (!canonicalCurrency.equals(money.currency())) {
                throw new IllegalStateException("Stored unit price currency differs from ProductJpa.devise");
            }
            Unit unit = new Unit(row.getUnitCode());
            if ("SALE".equals(row.getPriceKind()) && money.priceBasis() == PriceBasis.TTC) {
                putUnique(sales, unit, money);
            } else if ("PURCHASE".equals(row.getPriceKind()) && money.priceBasis() == PriceBasis.HT) {
                putUnique(purchases, unit, money);
            } else {
                throw new IllegalStateException("Unit price kind and tax basis disagree for " + row.getUnitCode());
            }
        }
        return new Snapshot(2, productPricingVersion, baseUnit, canonicalCurrency, sales, purchases);
    }

    private void putUnique(Map<Unit, Money> target, Unit unit, Money money) {
        if (target.put(unit, money) != null) throw new IllegalStateException("Duplicate unit pricing row: " + unit.code());
    }

    private Currency canonicalProductCurrency(ProductJpa product) {
        try {
            return new Currency(product.getDevise());
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("Product has no valid canonical currency: " + product.getId(), exception);
        }
    }
}
