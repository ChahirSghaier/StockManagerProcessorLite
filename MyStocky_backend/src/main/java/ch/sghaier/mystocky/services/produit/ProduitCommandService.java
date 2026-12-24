package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.*;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.services.AuditService;
import ch.sghaier.mystocky.services.StockMovementFactory;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingCommand;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.domain.PriceMutation;
import ch.sghaier.mystocky.product.domain.ProductId;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProduitCommandService {

    private final ProduitValidator produitValidator;
    private final JpaProductRepository jpaProductRepository;
    private final JpaCategoryRepository jpaCategoryRepository;
    private final IPricingService pricingService;
    private final IStockService stockService;
    private final ProduitMapper produitMapper;
    private final StockWriteService stockWriteService;
    private final AuditService auditService;
    private final JpaStockBalanceRepository stockBalanceRepository;
    private final ProductJsonParser productJsonParser;
    private final MoneyV2ProductPricingUseCase moneyV2ProductPricingUseCase;
    private final ProductUnitPricingUseCase productUnitPricingUseCase;

    @Transactional
    public ProduitResponse createProduit(CreateProduitRequest request, String userId) {
        log.info("Creation produit SKU: {}", request.getSku());
        Optional<ProductJpa> existing = jpaProductRepository.findBySku(request.getSku());
        if (existing.isPresent()) {
            throw skuConflict(request.getSku(), existing.get());
        }
        if (request.getCategorieId() != null && !request.getCategorieId().isBlank()) {
            jpaCategoryRepository.findById(request.getCategorieId())
                    .orElseThrow(() ->
                            new NotFoundException("Categorie introuvable : " + request.getCategorieId()));
        }
        produitValidator.validateCompositeUnitSystemRules(
                request.getAttributs(), request.getStock(), null);
        // Ensure baseUnit is always set (default "piece" per V1.0 spec)
        Map<String, Object> attributs = request.getAttributs() != null ? new LinkedHashMap<>(request.getAttributs()) : new LinkedHashMap<>();
        Map<String, Object> unitSystem = (Map<String, Object>) attributs.get("unitSystem");
        if (unitSystem == null) {
            unitSystem = new LinkedHashMap<>();
        } else {
            unitSystem = new LinkedHashMap<>(unitSystem);
        }
        attributs.put("unitSystem", unitSystem);
        String baseUnitRaw = unitSystem.get("baseUnit") != null ? String.valueOf(unitSystem.get("baseUnit")) : "";
        String baseUnit = baseUnitRaw.isBlank() ? "piece" : UnitNormalizer.normalize(baseUnitRaw);
        unitSystem.put("baseUnit", baseUnit);
        Map<String, BigDecimal> initialSaleUnitPrices = readUnitPriceMap(attributs, "vente", "sale", "sales");
        Map<String, BigDecimal> initialPurchaseUnitPrices = readUnitPriceMap(attributs, "achat", "purchase");
        // Money v2 base prices and the unit-price table are the only canonical stores for new products.
        attributs.remove("unitPricing");
        attributs.remove("unitPrices");
        ValidatedCreatePricing validatedPricing = validateCreatePricing(request);
        ProductJpa jpa = new ProductJpa();
        jpa.setId(UUID.randomUUID().toString());
        jpa.setDateCreation(LocalDateTime.now());
        jpa.setDateModification(LocalDateTime.now());
        jpa.setCreeParUserId(userId);
        jpa.setModifieParUserId(userId);
        jpa.setActif(true);
        jpa.setStatut("EN_STOCK");
        jpa.setSku(request.getSku());
        jpa.setNom(request.getNom());
        jpa.setDescription(request.getDescription());
        if (request.getCategorieId() != null && !request.getCategorieId().isBlank()) {
            jpa.setCategorieId(request.getCategorieId());
        }
        jpa.setCodeBarres(request.getCodeBarres());
        String attributsJson = productJsonParser.writeAttributs(attributs);
        jpa.setAttributs(attributsJson != null ? attributsJson : "{}");
        jpa.setBaseUnit(baseUnit);
        jpa.setUnitPricingSchemaVersion(2);
        pricingService.initPricing(jpa, request);
        jpa.setDevise(validatedPricing.currency().code());
        // Money v2 is the sole source of truth for base prices on newly created products.
        jpa.setPrixAchat(null);
        jpa.setPrixVente(null);
        jpa = jpaProductRepository.save(jpa);
        ProductId productId = new ProductId(jpa.getId());
        moneyV2ProductPricingUseCase.execute(new MoneyV2ProductPricingCommand(
                productId,
                PriceMutation.set(validatedPricing.purchasePrice()),
                validatedPricing.salePrice() == null
                        ? PriceMutation.keep()
                        : PriceMutation.set(validatedPricing.salePrice())));
        productUnitPricingUseCase.initializeNewProduct(productId, baseUnit,
                initialSaleUnitPrices, initialPurchaseUnitPrices);
        // Resolve authoritative fiscal context before stock/audit side effects. Any failure
        // participates in this creation transaction and rolls the product and pricing back.
        moneyV2ProductPricingUseCase.readForAgent(productId);
        jpa = jpaProductRepository.findById(jpa.getId()).orElseThrow();
        stockService.initStock(jpa, request);
        Map<String, StockInfo> stock = loadPatchedStock(jpa);
        auditProductEvent("create", userId, jpa, "Creation produit");
        return produitMapper.toResponse(jpa, stock);
    }

    private ValidatedCreatePricing validateCreatePricing(CreateProduitRequest request) {
        if (request == null || request.getPricingInfo() == null) {
            throw new IllegalArgumentException("Le bloc pricing est obligatoire");
        }
        if (request.getPricingInfo().getPrixAchat() == null) {
            throw new IllegalArgumentException("Le prix d'achat doit etre fourni explicitement");
        }
        if (request.getTaxCode() == null || request.getTaxCode().isBlank()) {
            throw new IllegalArgumentException("Un taxCode explicite est requis pour créer le produit");
        }
        String currencyCode = request.getPricingInfo().getDevise();
        if (currencyCode == null || currencyCode.isBlank()) {
            throw new IllegalArgumentException("La devise du produit doit etre fournie explicitement");
        }

        Currency currency = new Currency(currencyCode);
        MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(CurrencyScalePolicy.v1());
        Money purchase = new Money(request.getPricingInfo().getPrixAchat(), currency, PriceBasis.HT);
        validateNewPrice(purchase, canonicalizer, "Le prix d'achat");

        Money sale = request.getPricingInfo().getPrixVente() == null
                ? null
                : new Money(request.getPricingInfo().getPrixVente(), currency, PriceBasis.TTC);
        if (sale != null) {
            validateNewPrice(sale, canonicalizer, "Le prix de vente");
        }
        return new ValidatedCreatePricing(currency, purchase, sale);
    }

    private void validateNewPrice(Money money, MoneyCanonicalizer canonicalizer, String label) {
        if (money.amount().signum() < 0) {
            throw new IllegalArgumentException(label + " ne peut pas etre negatif");
        }
        canonicalizer.canonicalizeExact(money);
    }

    private record ValidatedCreatePricing(Currency currency, Money purchasePrice, Money salePrice) {
    }

    private Map<String, BigDecimal> readUnitPriceMap(Map<String, Object> attributes, String... keys) {
        Object rawRoot = attributes.get("unitPricing");
        if (!(rawRoot instanceof Map<?, ?>)) rawRoot = attributes.get("unitPrices");
        if (!(rawRoot instanceof Map<?, ?>)) return Map.of();
        Map<?, ?> root = (Map<?, ?>) rawRoot;
        Map<String, BigDecimal> result = new LinkedHashMap<>();
        for (String key : keys) {
            Object rawMap = root.get(key);
            if (!(rawMap instanceof Map<?, ?> values)) continue;
            values.forEach((rawUnit, rawAmount) -> {
                if (rawUnit == null || rawAmount == null) return;
                String unit = UnitNormalizer.normalize(String.valueOf(rawUnit));
                BigDecimal amount = exactIncomingUnitPrice(rawAmount, unit);
                if (result.put(unit, amount) != null) {
                    throw new IllegalArgumentException("Prix unitaire duplique apres normalisation : " + unit);
                }
            });
        }
        return result;
    }

    private BigDecimal exactIncomingUnitPrice(Object rawAmount, String unit) {
        if (rawAmount instanceof BigDecimal amount) return amount;
        if (rawAmount instanceof String amount) {
            try {
                return new BigDecimal(amount);
            } catch (NumberFormatException exception) {
                throw new IllegalArgumentException("Prix unitaire invalide pour " + unit, exception);
            }
        }
        if (rawAmount instanceof Byte || rawAmount instanceof Short || rawAmount instanceof Integer || rawAmount instanceof Long) {
            return BigDecimal.valueOf(((Number) rawAmount).longValue());
        }
        if (rawAmount instanceof java.math.BigInteger amount) return new BigDecimal(amount);
        throw new IllegalArgumentException("Le prix unitaire de " + unit
                + " doit être transmis comme chaîne décimale exacte, pas comme flottant");
    }

    @Transactional
    public ProduitResponse adjustStock(
            String prodId,
            AdjustStockRequest request,
            String userId,
            String correlationId
    ) {
        jpaProductRepository.lockProductRowForUpdate(prodId);
        ProductJpa jpa = loadJpa(prodId);

        if (request.getProduitId() != null && !request.getProduitId().isBlank() && !prodId.equals(request.getProduitId())) {
            throw new IllegalArgumentException("produitId du payload doit correspondre au path");
        }

        Map<String, StockInfo> stockBefore = loadPatchedStock(jpa);
        String resolvedUnit = request.getUnite();
        StockInfo before = stockBefore != null
                ? Optional.ofNullable(stockBefore.get(resolvedUnit)).map(StockInfo::clone).orElse(null)
                : null;

        // Business guard: stock initialization requires a defined baseUnit
        if ("INITIALIZATION".equalsIgnoreCase(request.getOperationType())) {
            Map<String, Object> attrs = productJsonParser.parseAttributs(jpa);
            String baseU = resolveBaseUnit(attrs);
            if (baseU == null || baseU.isBlank()) {
                throw new IllegalArgumentException(
                    "Ce produit n'a pas d'unit\u00e9 de stock d\u00e9finie. Veuillez configurer son unit\u00e9 de base."
                );
            }
        }
        stockService.adjustStock(jpa, request, userId);

        StockMovementCommand movement = StockMovementFactory.from(
                jpa,
                request,
                before,
                null,
                userId,
                correlationId
        );

        stockWriteService.writeStockChange(movement);
        Map<String, StockInfo> stockAfter = productJsonParser.parseStock(jpa);
        jpa = saveJpa(jpa);
        auditProductEvent("update_stock", userId, jpa, "Ajustement stock (" + request.getUnite() + ")");
        return produitMapper.toResponse(jpa, stockAfter);
    }

    @Transactional
    public void deleteProduit(String id, String userId) {
        ProductJpa jpa = loadJpa(id);
        jpa.setActif(false);
        jpa.setStatut("inactif");
        jpa.setDateModification(LocalDateTime.now());
        jpa.setModifieParUserId(userId);
        saveJpa(jpa);
        auditProductEvent("delete", userId, jpa, "Desactivation produit");
    }

    private ProductJpa loadJpa(String id) {
        return jpaProductRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Produit introuvable : " + id));
    }

    private Map<String, StockInfo> loadPatchedStock(ProductJpa jpa) {
        Map<String, StockInfo> stock = productJsonParser.parseStock(jpa);
        List<StockBalanceJpa> balances = stockBalanceRepository.findByProduct_Id(jpa.getId());
        double totalQty = balances.stream()
                .mapToDouble(b -> b.getCurrentQuantity() != null ? b.getCurrentQuantity() : 0.0)
                .sum();
        if (!stock.isEmpty()) {
            BigDecimal total = BigDecimal.valueOf(totalQty);
            for (StockInfo info : stock.values()) {
                info.setQuantiteActuelle(total);
                info.setQuantitesParLocalisation(null);
            }
        } else if (!balances.isEmpty()) {
            StockInfo info = StockInfo.builder()
                    .unite("default")
                    .quantiteActuelle(BigDecimal.valueOf(totalQty))
                    .localisation(balances.get(0).getLocationCode())
                    .quantitesParLocalisation(new LinkedHashMap<>())
                    .lastUpdate(LocalDateTime.now())
                    .build();
            stock.put("default", info);
        }
        return stock;
    }

    private ProductJpa saveJpa(ProductJpa jpa) {
        return jpaProductRepository.save(jpa);
    }

    private void auditProductEvent(String action, String userId, ProductJpa jpa, String details) {
        auditService.log(
                action,
                "success",
                buildProductAuditDetails(details, jpa),
                jpa != null ? jpa.getId() : null,
                "PRODUIT",
                userId
        );
    }

    private String buildProductAuditDetails(String details, ProductJpa jpa) {
        List<String> chunks = new ArrayList<>();

        if (hasText(details)) {
            chunks.add(details.trim());
        }

        if (jpa != null) {
            if (hasText(jpa.getNom())) {
                chunks.add("Produit: " + jpa.getNom().trim());
            }
            if (hasText(jpa.getSku())) {
                chunks.add("SKU: " + jpa.getSku().trim());
            }
            if (hasText(jpa.getDescription())) {
                chunks.add("Description: " + compactText(jpa.getDescription(), 140));
            }
            if (hasText(jpa.getCategorieId())) {
                String categorieId = jpa.getCategorieId().trim();
                String categorieNom = resolveCategorieNom(categorieId);
                if (hasText(categorieNom)) {
                    chunks.add("Categorie: " + categorieNom + " (" + categorieId + ")");
                } else {
                    chunks.add("Categorie: " + categorieId);
                }
            }
        }

        if (chunks.isEmpty()) {
            return "Action produit";
        }
        return String.join(" | ", chunks);
    }

    private String resolveCategorieNom(String categorieId) {
        if (!hasText(categorieId)) {
            return "";
        }

        return jpaCategoryRepository.findById(categorieId.trim())
                .map(CategoryJpa::getName)
                .filter(this::hasText)
                .map(String::trim)
                .orElse("");
    }

    private String resolveBaseUnit(Map<String, Object> attributs) {
        if (attributs == null) return null;
        Map<?, ?> unitSystem = (Map<?, ?>) attributs.get("unitSystem");
        if (unitSystem == null) return null;
        String baseUnit = unitSystem.get("baseUnit") != null ? String.valueOf(unitSystem.get("baseUnit")) : "";
        return baseUnit.isBlank() ? null : UnitNormalizer.normalize(baseUnit);
    }

    private void synchronizeBaseSalePrice(ProductJpa product) {
        Map<String, Object> attributes = productJsonParser.parseAttributs(product);
        if (attributes == null) {
            attributes = new LinkedHashMap<>();
        }
        synchronizeBaseSalePrice(product, attributes);
        String json = productJsonParser.writeAttributs(attributes);
        product.setAttributs(json != null ? json : "{}");
    }

    private void synchronizeBaseSalePrice(ProductJpa product, Map<String, Object> attributes) {
        Map<String, Object> safeAttributes = attributes != null ? attributes : new LinkedHashMap<>();
        String baseUnit = resolveBaseUnit(safeAttributes);
        if (baseUnit == null || baseUnit.isBlank()) {
            baseUnit = product.getBaseUnit() != null ? UnitNormalizer.normalize(product.getBaseUnit()) : "piece";
        }

        String pricingKey = "unitPricing";
        Map<String, Object> unitPricing = copyMap(safeAttributes.get(pricingKey));
        if (unitPricing.isEmpty()) {
            Map<String, Object> legacyPricing = copyMap(safeAttributes.get("unitPrices"));
            if (!legacyPricing.isEmpty()) {
                pricingKey = "unitPrices";
                unitPricing = legacyPricing;
            }
        }

        Map<String, Object> salePrices = new LinkedHashMap<>();
        for (String alias : List.of("sales", "sale", "vente")) {
            Object rawMap = unitPricing.get(alias);
            if (rawMap instanceof Map<?, ?> priceMap) {
                priceMap.forEach((unit, amount) -> salePrices.put(String.valueOf(unit), amount));
            }
        }
        String canonicalBaseUnit = UnitNormalizer.normalize(baseUnit);
        salePrices.keySet().removeIf(unit -> UnitNormalizer.normalize(unit).equals(canonicalBaseUnit));
        if (product.getPrixVente() != null) {
            salePrices.put(canonicalBaseUnit, product.getPrixVente());
        }

        unitPricing.remove("sale");
        unitPricing.remove("sales");
        if (salePrices.isEmpty()) {
            unitPricing.remove("vente");
        } else {
            unitPricing.put("vente", salePrices);
        }
        safeAttributes.put(pricingKey, unitPricing);
    }

    private Map<String, Object> copyMap(Object value) {
        Map<String, Object> result = new LinkedHashMap<>();
        if (value instanceof Map<?, ?> map) {
            map.forEach((key, entryValue) -> result.put(String.valueOf(key), entryValue));
        }
        return result;
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }

    private String compactText(String value, int maxLength) {
        String normalized = value == null
                ? ""
                : value.trim().replaceAll("\\s+", " ");
        if (normalized.length() <= maxLength) {
            return normalized;
        }
        return normalized.substring(0, Math.max(0, maxLength - 3)) + "...";
    }

    private ConflictException skuConflict(String sku, ProductJpa existing) {
        boolean archived = Boolean.FALSE.equals(existing.getActif());
        if (archived) {
            return new ConflictException(
                    "Cette référence a déjà été utilisée par un produit archivé : " + sku,
                    "PRODUCT_SKU_ALREADY_USED_HISTORY",
                    "sku");
        }
        return new ConflictException(
                "SKU deja existant : " + sku,
                "PRODUCT_SKU_ALREADY_EXISTS",
                "sku");
    }
}
