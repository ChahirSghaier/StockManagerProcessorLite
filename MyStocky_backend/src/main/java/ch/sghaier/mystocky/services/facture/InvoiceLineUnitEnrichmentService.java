package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.entities.facture.ExactInvoiceCostSnapshot;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.pricing.api.ProductUnitPricingPort;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingResult;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceCodec;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.produit.UnitHierarchyEngine;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class InvoiceLineUnitEnrichmentService {

    private final JpaProductRepository jpaProductRepository;
    private final UnitHierarchyEngine unitHierarchyEngine;
    private final MoneyV2ProductPricingUseCase basePricing;
    private final ProductUnitPricingUseCase unitPricing;
    private final CompanyConfigService companyConfigService;

    private final CurrencyScalePolicy scalePolicy = CurrencyScalePolicy.v1();
    private final MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(scalePolicy);
    private final MoneyPersistenceCodec snapshotCodec = new MoneyPersistenceCodec(scalePolicy);

    /** Uses the company currency when the invoice has not selected one explicitly. */
    public void enrichLines(List<LigneFacture> lignes) {
        enrichLines(lignes, null);
    }

    /**
     * Converts quantities and snapshots qualified Money v2 purchase costs for new product lines.
     * Existing persisted lines are converted for stock purposes but their historical costs are untouched.
     */
    public void enrichLines(List<LigneFacture> lignes, String invoiceCurrencyCode) {
        if (lignes == null || lignes.isEmpty()) return;

        String effectiveCurrency = invoiceCurrencyCode == null || invoiceCurrencyCode.isBlank()
                ? companyConfigService.getCurrency() : invoiceCurrencyCode;
        Map<String, ProductJpa> productsById = loadProducts(lignes);
        Map<String, MoneyV2ProductPricingResult> basePricingByProduct = new HashMap<>();
        Map<String, ProductUnitPricingPort.Snapshot> unitPricingByProduct = new HashMap<>();

        for (LigneFacture line : lignes) {
            enrichLine(line, effectiveCurrency, productsById, basePricingByProduct, unitPricingByProduct);
        }
    }

    private void enrichLine(LigneFacture line, String invoiceCurrencyCode,
                            Map<String, ProductJpa> productsById,
                            Map<String, MoneyV2ProductPricingResult> basePricingByProduct,
                            Map<String, ProductUnitPricingPort.Snapshot> unitPricingByProduct) {
        if (line == null) return;
        if (line.getServiceId() != null && !line.getServiceId().isBlank()) return;

        String productId = line.getProduitId() != null ? line.getProduitId().trim() : "";
        if (productId.isBlank()) return;

        ProductJpa product = productsById.get(productId);
        if (product == null) {
            throw new IllegalArgumentException("Produit introuvable pour la conversion d'unité: " + productId);
        }

        String unitCode = line.getUnite() != null ? line.getUnite().trim() : "";
        if (unitCode.isBlank()) {
            throw new IllegalArgumentException("Unité de vente obligatoire pour le produit " + productId);
        }
        if (line.getQuantite() == null || !Double.isFinite(line.getQuantite()) || line.getQuantite() <= 0) {
            throw new IllegalArgumentException("Quantité invalide pour le produit " + productId);
        }

        BigDecimal requestedQuantity = BigDecimal.valueOf(line.getQuantite());
        UnitHierarchyEngine.ConversionResult conversion;
        try {
            conversion = unitHierarchyEngine.convertToStockUnit(product, requestedQuantity, unitCode);
            if (conversion == null || conversion.stockUnit() == null || conversion.stockUnit().isBlank()
                    || conversion.convertedQuantity() == null || conversion.convertedQuantity().signum() <= 0) {
                throw new IllegalArgumentException("Résultat de conversion invalide pour le produit " + productId
                        + " et l'unité " + unitCode);
            }
            line.setUniteBase(conversion.stockUnit());
            line.setQuantiteBase(conversion.convertedQuantity().doubleValue());
            line.setConversionLabel(conversion.equivalenceLabel());
        } catch (Exception exception) {
            throw new IllegalArgumentException("Conversion d'unité impossible pour le produit " + productId
                    + " et l'unité " + unitCode, exception);
        }

        // B2.1c: an existing line is an immutable historical cost snapshot. Its presence in a PUT
        // is never a request to resolve today's product tariff again.
        if (line.getId() != null) return;

        // Never trust a client-supplied cost on a new line. If no qualified Money v2 tariff exists,
        // both fields remain absent; legacy product columns and JSON are intentionally not consulted.
        line.setCoutUnitaireHT(null);
        line.setCoutTotalHT(null);
        line.setExactCostSnapshot(null);

        String cacheKey = productId;
        MoneyV2ProductPricingResult baseSnapshot = basePricingByProduct.computeIfAbsent(cacheKey,
                ignored -> basePricing.read(new ProductId(productId)));
        ProductUnitPricingPort.Snapshot unitSnapshot = unitPricingByProduct.computeIfAbsent(cacheKey,
                ignored -> unitPricing.read(new ProductId(productId)));

        String baseUnit = UnitNormalizer.normalize(unitSnapshot.baseUnit());
        if (product.getBaseUnit() != null && !product.getBaseUnit().isBlank()
                && !baseUnit.equals(UnitNormalizer.normalize(product.getBaseUnit()))) {
            throw new IllegalStateException("Money v2 unit snapshot differs from the product base unit: " + productId);
        }
        if (baseSnapshot.pricingSchemaVersion() == 2 || unitSnapshot.schemaVersion() == 2) {
            Currency invoiceCurrency = new Currency(invoiceCurrencyCode);
            if (!invoiceCurrency.equals(unitSnapshot.currency())) {
                throw new IllegalArgumentException("La devise Money v2 du produit doit correspondre à celle de la facture");
            }
            if (baseSnapshot.pricingSchemaVersion() == 2
                    && !baseSnapshot.pricing().currency().equals(unitSnapshot.currency())) {
                throw new IllegalStateException("Base and unit pricing currencies differ for product " + productId);
            }
        }
        Unit requestedUnit = new Unit(unitCode);
        Money purchaseTariff = resolvePurchaseTariff(requestedUnit, baseUnit, baseSnapshot, unitSnapshot, productId);
        if (purchaseTariff == null) return;

        Currency invoiceCurrency = new Currency(invoiceCurrencyCode);
        Currency productCurrency = unitSnapshot.currency();
        if (!productCurrency.equals(purchaseTariff.currency())
                || !invoiceCurrency.equals(purchaseTariff.currency())) {
            throw new IllegalArgumentException("La devise du tarif d'achat Money v2 doit correspondre au produit et à la facture");
        }
        if (purchaseTariff.priceBasis() != PriceBasis.HT) {
            throw new IllegalArgumentException("Le coût d'achat d'une ligne doit être un tarif Money v2 HT");
        }
        if (purchaseTariff.amount().signum() < 0) {
            throw new IllegalArgumentException("Le coût d'achat Money v2 ne peut pas être négatif");
        }

        Money canonicalTariff = canonicalizer.canonicalizeExact(purchaseTariff);
        BigDecimal unitCostInBaseUnit = canonicalTariff.amount();
        if (!requestedUnit.code().equals(baseUnit)) {
            BigDecimal conversionFactor;
            try {
                conversionFactor = conversion.convertedQuantity().divide(requestedQuantity);
                if (conversionFactor.signum() <= 0) throw new ArithmeticException("Non-positive conversion factor");
                unitCostInBaseUnit = canonicalAtCurrencyScale(
                        canonicalTariff.amount().divide(conversionFactor), canonicalTariff.currency());
            } catch (ArithmeticException exception) {
                throw new IllegalArgumentException("Le tarif de l'unité " + unitCode
                        + " ne peut pas être converti exactement en coût par " + baseUnit, exception);
            }
        }

        BigDecimal totalCost = canonicalAtCurrencyScale(
                unitCostInBaseUnit.multiply(conversion.convertedQuantity()), canonicalTariff.currency());
        Money unitCost = new Money(unitCostInBaseUnit, canonicalTariff.currency(), PriceBasis.HT);
        Money totalCostMoney = new Money(totalCost, canonicalTariff.currency(), PriceBasis.HT);
        // Validate exact int64 storage before the invoice repository boundary. Otherwise Spring's
        // @Repository exception translation can turn a domain overflow into an internal 500.
        snapshotCodec.encode(unitCost);
        snapshotCodec.encode(totalCostMoney);
        line.setCoutUnitaireHT(unitCost.amount());
        line.setCoutTotalHT(totalCostMoney.amount());
        line.setExactCostSnapshot(new ExactInvoiceCostSnapshot(
                unitCost, totalCostMoney, scalePolicy.version()));
    }

    private Money resolvePurchaseTariff(Unit requestedUnit, String baseUnit,
                                        MoneyV2ProductPricingResult baseSnapshot,
                                        ProductUnitPricingPort.Snapshot unitSnapshot,
                                        String productId) {
        if (requestedUnit.code().equals(baseUnit)) {
            if (baseSnapshot.pricingSchemaVersion() != 2) return null;
            if (!baseSnapshot.pricing().currency().equals(unitSnapshot.currency())) {
                throw new IllegalStateException("Base and unit pricing currencies differ for product " + productId);
            }
            return baseSnapshot.pricing().purchasePrice().orElse(null);
        }
        if (unitSnapshot.schemaVersion() != 2) return null;
        return unitSnapshot.purchasePrices().get(requestedUnit);
    }

    private BigDecimal canonicalAtCurrencyScale(BigDecimal amount, Currency currency) {
        int scale = scalePolicy.scaleFor(currency);
        BigDecimal exact = amount.setScale(scale, RoundingMode.UNNECESSARY);
        return canonicalizer.canonicalizeExact(new Money(exact, currency, PriceBasis.HT)).amount();
    }

    private Map<String, ProductJpa> loadProducts(List<LigneFacture> lignes) {
        Map<String, ProductJpa> cache = new HashMap<>();
        for (LigneFacture line : lignes) {
            if (line == null || line.getProduitId() == null || line.getProduitId().isBlank()) continue;
            String productId = line.getProduitId().trim();
            if (cache.containsKey(productId)) continue;
            jpaProductRepository.findById(productId).ifPresent(product -> cache.put(productId, product));
        }
        return cache;
    }
}
