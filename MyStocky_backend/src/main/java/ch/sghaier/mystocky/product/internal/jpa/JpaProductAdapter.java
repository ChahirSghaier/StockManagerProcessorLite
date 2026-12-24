package ch.sghaier.mystocky.product.internal.jpa;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.pricing.api.ProductPricingPort;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.ProductPricing;
import ch.sghaier.mystocky.product.api.ProductCategoryPort;
import ch.sghaier.mystocky.product.api.ProductRepositoryPort;
import ch.sghaier.mystocky.product.api.ProductUpdateSnapshot;
import ch.sghaier.mystocky.product.api.ProductUpdateSnapshotPort;
import ch.sghaier.mystocky.product.api.ProductUnitStatePort;
import ch.sghaier.mystocky.product.domain.Product;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.services.produit.ProductJsonParser;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Repository
@RequiredArgsConstructor
public class JpaProductAdapter implements ProductRepositoryPort, ProductPricingPort, ProductUnitStatePort,
        ProductCategoryPort, ProductUpdateSnapshotPort {
    private final JpaProductRepository products;
    private final JpaCategoryRepository categories;
    private final JpaStockBalanceRepository balances;
    private final JpaStockMovementRepository movements;
    private final ProductJpaMapper mapper;
    private final ProductJsonParser stockParser;

    @Override
    public void lockForUnitChange(ProductId id) {
        products.lockProductRowForUpdate(id.value());
    }

    @Override
    public Optional<Product> findById(ProductId id) {
        return products.findById(id.value()).map(mapper::toDomain);
    }

    @Override
    public Optional<ProductUpdateSnapshot> findUpdateSnapshot(ProductId id) {
        return products.findById(id.value()).map(entity -> new ProductUpdateSnapshot(
                entity.getSku(), entity.getNom(), entity.getCategorieId(), entity.getCodeBarres(),
                entity.getPrixAchat(), entity.getPrixVente(), entity.getDevise(), entity.getTauxTva(),
                entity.getPricingSchemaVersion()));
    }

    @Override
    public Optional<Product> findBySku(String sku) {
        return products.findBySku(sku).map(mapper::toDomain);
    }

    @Override
    @Transactional
    public Product save(Product product, String modifiedBy, Map<String, Object> replacementAttributes, boolean persistStructure) {
        ProductJpa entity = products.findById(product.id().value())
                .orElseThrow(() -> new IllegalStateException("Product disappeared during update: " + product.id().value()));
        mapper.apply(product, entity, modifiedBy, replacementAttributes, persistStructure);
        return mapper.toDomain(products.save(entity));
    }

    @Override
    public Map<String, Object> findAttributes(ProductId id) {
        ProductJpa entity = products.findById(id.value())
                .orElseThrow(() -> new IllegalStateException("Product disappeared: " + id.value()));
        return mapper.readAttributes(entity.getAttributs());
    }

    @Override
    public boolean exists(String categoryId) {
        return categories.existsById(categoryId);
    }

    @Override
    public boolean hasStockMovements(ProductId id) {
        return movements.existsByProduct_Id(id.value());
    }

    @Override
    public boolean hasStockBalance(ProductId id) {
        return balances.existsByProduct_Id(id.value());
    }

    @Override
    public Set<String> stockUnits(ProductId id) {
        ProductJpa entity = products.findById(id.value()).orElseThrow();
        Map<String, StockInfo> stock = stockParser.parseStock(entity);
        if (stock.isEmpty() && !balances.findByProduct_Id(id.value()).isEmpty()) return Set.of("default");
        return stock.keySet().stream().map(UnitNormalizer::normalize).collect(Collectors.toUnmodifiableSet());
    }

    @Override
    public ProductPricing findByProductId(ProductId id) {
        ProductJpa entity = products.findById(id.value())
                .orElseThrow(() -> new IllegalStateException("Product not found: " + id.value()));
        int schemaVersion = unitPricingSchemaVersion(entity);
        Map<String, Object> attributes = schemaVersion == 1
                ? mapper.readAttributes(entity.getAttributs()) : Map.of();
        Map<Unit, BigDecimal> salePrices = schemaVersion == 1
                ? readPrices(attributes, "vente", "sale", "sales") : new LinkedHashMap<>();
        Map<Unit, BigDecimal> purchasePrices = schemaVersion == 1
                ? readPrices(attributes, "achat", "purchase") : new LinkedHashMap<>();
        Unit base = new Unit(entity.getBaseUnit() == null ? "piece" : entity.getBaseUnit());
        salePrices.remove(base);
        return ProductPricing.legacy(entity.getDevise(), entity.getPrixAchat(), entity.getPrixVente(),
                salePrices, purchasePrices, entity.getTauxTva(), entity.getTauxTva() != null
                        && entity.getTauxTva().compareTo(BigDecimal.ZERO) > 0);
    }

    @Override
    @Transactional
    public ProductPricing save(ProductId id, ProductPricing pricing, Unit baseUnit) {
        ProductJpa entity = products.findById(id.value()).orElseThrow();
        int schemaVersion = unitPricingSchemaVersion(entity);
        entity.setPrixAchat(pricing.purchasePrice().map(money -> money.amount()).orElse(null));
        entity.setPrixVente(pricing.baseSalePrice().map(money -> money.amount()).orElse(null));
        entity.setDevise(Currency.UNKNOWN_CODE.equals(pricing.currency().code()) ? null : pricing.currency().code());
        entity.setTauxTva(pricing.taxRate());

        if (schemaVersion == 1) {
            Map<String, Object> attributes = mapper.readAttributes(entity.getAttributs());
            Map<String, Object> unitPricing = new LinkedHashMap<>();
            Map<String, BigDecimal> sales = new LinkedHashMap<>();
            pricing.configuredSalePrices().forEach((unit, money) -> {
                if (!unit.equals(baseUnit)) sales.put(unit.code(), money.amount());
            });
            pricing.baseSalePrice().ifPresent(money -> sales.put(baseUnit.code(), money.amount()));
            Map<String, BigDecimal> purchases = new LinkedHashMap<>();
            pricing.configuredPurchasePrices().forEach((unit, money) -> purchases.put(unit.code(), money.amount()));
            if (!sales.isEmpty()) unitPricing.put("vente", sales);
            if (!purchases.isEmpty()) unitPricing.put("achat", purchases);
            if (unitPricing.isEmpty()) attributes.remove("unitPricing"); else attributes.put("unitPricing", unitPricing);
            attributes.remove("unitPrices");
            entity.setAttributs(mapper.writeAttributes(attributes));
        }
        products.save(entity);
        return pricing;
    }

    @Override
    public Map<Unit, BigDecimal> configuredSalePrices(ProductId id) {
        return findByProductId(id).configuredSalePrices().entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, entry -> entry.getValue().amount()));
    }

    @Override
    public Map<Unit, BigDecimal> configuredPurchasePrices(ProductId id) {
        return findByProductId(id).configuredPurchasePrices().entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, entry -> entry.getValue().amount()));
    }

    private int unitPricingSchemaVersion(ProductJpa entity) {
        Integer version = entity.getUnitPricingSchemaVersion();
        int resolved = version == null ? 1 : version;
        if (resolved != 1 && resolved != 2) {
            throw new IllegalStateException("Unsupported unit pricing schema version: " + resolved);
        }
        return resolved;
    }

    private Map<Unit, BigDecimal> readPrices(Map<String, Object> attributes, String... keys) {
        Map<String, Object> root = map(attributes.get("unitPricing"));
        if (root.isEmpty()) root = map(attributes.get("unitPrices"));
        Map<Unit, BigDecimal> result = new LinkedHashMap<>();
        for (String key : keys) {
            Map<String, Object> values = map(root.get(key));
            values.forEach((unit, raw) -> {
                BigDecimal amount = decimal(raw);
                if (amount != null) result.put(new Unit(unit), amount);
            });
        }
        return result;
    }

    private Map<String, Object> map(Object raw) {
        Map<String, Object> result = new LinkedHashMap<>();
        if (raw instanceof Map<?, ?> values) values.forEach((key, value) -> result.put(String.valueOf(key), value));
        return result;
    }

    private BigDecimal decimal(Object raw) {
        if (raw == null) return null;
        try { return new BigDecimal(String.valueOf(raw)); }
        catch (NumberFormatException exception) { return null; }
    }
}
