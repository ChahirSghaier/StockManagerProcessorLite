package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.PricingInfoResponse;
import ch.sghaier.mystocky.dto.produit.ProduitListResponse;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.dto.produit.StockInfoResponse;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductImageRepository;
import ch.sghaier.mystocky.domain.entity.ProductImageJpa;
import ch.sghaier.mystocky.fiscal.FiscalLocalization;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.services.pricing.PricingDomainService;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceCodec;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceValue;
import ch.sghaier.mystocky.inventory.internal.ReadDomain;
import ch.sghaier.mystocky.inventory.internal.ReadDomainType;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
@ReadDomain(ReadDomainType.COMPATIBILITY)
public class ProduitMapper {
    private static final CurrencyScalePolicy MONEY_SCALE_POLICY = CurrencyScalePolicy.v1();
    private static final MoneyPersistenceCodec MONEY_CODEC = new MoneyPersistenceCodec(MONEY_SCALE_POLICY);

    private final StockThresholdPolicy stockThresholdPolicy;
    private final CommercialUnitSemanticsService commercialUnitSemanticsService;
    private final UnitHierarchyEngine unitHierarchyEngine;
    private final JpaProductImageRepository productImageRepository;
    private final ProductJsonParser productJsonParser;
    private final FiscalLocalizationRegistry fiscalLocalizationRegistry;

    public ProduitResponse toResponse(ProductJpa jpa) {
        return toResponse(jpa, null);
    }

    public ProduitResponse toResponse(ProductJpa jpa, Map<String, StockInfo> overriddenStock) {
        Map<String, StockInfo> stock = overriddenStock != null ? overriddenStock : productJsonParser.parseStock(jpa);
        Map<String, Object> attributs = productJsonParser.parseAttributs(jpa);
        List<String> imageIds = productImageRepository.findByProduct_IdOrderBySortOrderAscIdAsc(jpa.getId())
                .stream().map(img -> String.valueOf(img.getId())).toList();

        boolean moneyV2 = isMoneyV2(jpa);
        PricingDomainService.PriceCalculation pricing = PricingDomainService.compute(
                moneyV2 ? null : jpa.getPrixAchat(), moneyV2 ? null : jpa.getPrixVente(), jpa.getDevise(),
                false, PricingDomainService.isTaxApplicable(jpa.getTauxTva()), jpa.getTauxTva()
        );

        BigDecimal stockTotal = getTotalStock(stock);

        return ProduitResponse.builder()
                .id(jpa.getId())
                .sku(jpa.getSku())
                .nom(jpa.getNom())
                .description(jpa.getDescription())
                .categorie(jpa.getCategorieId())
                .categorieId(jpa.getCategorieId())
                .pricing(toPricingResponse(jpa))
                .stock(toStockResponse(stock))
                .images(imageIds)
                .codeBarres(jpa.getCodeBarres())
                .attributs(attributs)
                .statut(jpa.getStatut())
                .actif(jpa.getActif())
                .stockTotal(stockTotal.doubleValue())
                .valeurStock(moneyV2 ? null
                        : pricing.prixAchatHt != null ? pricing.prixAchatHt.multiply(stockTotal) : BigDecimal.ZERO)
                .valeurCommerciale(moneyV2 ? null
                        : pricing.prixVente != null ? pricing.prixVente.multiply(stockTotal) : BigDecimal.ZERO)
                .purchaseReferences(moneyV2 ? List.of() : commercialUnitSemanticsService.buildReferencePrices(
                        jpa,
                        CommercialUnitSemanticsService.PricingMode.ACHAT
                ))
                .saleReferences(moneyV2 ? List.of() : commercialUnitSemanticsService.buildReferencePrices(
                        jpa,
                        CommercialUnitSemanticsService.PricingMode.VENTE
                ))
                .conditioningSummary(commercialUnitSemanticsService.buildConditioningSummary(jpa))
                .unitHierarchy(unitHierarchyEngine.toResponse(jpa))
                .taxCode(jpa.getTaxCode())
                .taxName(resolveTaxName(jpa.getTaxCode()))
                .dateCreation(jpa.getDateCreation())
                .dateModification(jpa.getDateModification())
                .build();
    }

    public ProduitListResponse toListResponse(ProductJpa jpa) {
        return toListResponse(jpa, null);
    }

    public ProduitListResponse toListResponse(ProductJpa jpa, Map<String, StockInfo> overriddenStock) {
        boolean moneyV2 = isMoneyV2(jpa);
        BigDecimal prixAchat = !moneyV2 && jpa.getPrixAchat() != null ? jpa.getPrixAchat() : BigDecimal.ZERO;
        BigDecimal prixVente = moneyV2 ? null : jpa.getPrixVente();
        PricingDomainService.PriceCalculation pricing = PricingDomainService.compute(
                moneyV2 ? null : prixAchat, prixVente, jpa.getDevise(),
                false, PricingDomainService.isTaxApplicable(jpa.getTauxTva()), jpa.getTauxTva()
        );
        Map<String, StockInfo> stock = overriddenStock != null ? overriddenStock : productJsonParser.parseStock(jpa);
        List<String> imageIds = productImageRepository.findByProduct_IdOrderBySortOrderAscIdAsc(jpa.getId())
                .stream().map(img -> String.valueOf(img.getId())).toList();
        BigDecimal stockTotal = getTotalStock(stock);

        return ProduitListResponse.builder()
                .id(jpa.getId())
                .sku(jpa.getSku())
                .nom(jpa.getNom())
                .categorie(jpa.getCategorieId())
                .categorieId(jpa.getCategorieId())
                .prixVente(moneyV2 ? null : prixVente)
                .pricing(toPricingResponse(jpa))
                .stockTotal(stockTotal.doubleValue())
                .valeurStock(moneyV2 ? null
                        : pricing.prixAchatHt != null ? pricing.prixAchatHt.multiply(stockTotal) : BigDecimal.ZERO)
                .valeurCommerciale(moneyV2 ? null
                        : pricing.prixVente != null ? pricing.prixVente.multiply(stockTotal) : BigDecimal.ZERO)
                .statut(jpa.getStatut())
                .actif(jpa.getActif())
                .codeBarres(jpa.getCodeBarres())
                .images(imageIds)
                .build();
    }

    public Map<String, StockInfoResponse> toStockResponse(Map<String, StockInfo> stock) {
        if (stock == null || stock.isEmpty()) return Map.of();

        return stock.entrySet().stream()
                .collect(Collectors.toMap(
                        Map.Entry::getKey,
                        e -> {
                            StockInfo s = e.getValue();
                            BigDecimal quantite = s.getQuantiteActuelle() != null ? s.getQuantiteActuelle() : BigDecimal.ZERO;
                            BigDecimal min = stockThresholdPolicy.getEffectiveMin(s);
                            String statut = stockThresholdPolicy.resolveUnitStatus(s);
                            return StockInfoResponse.builder()
                                    .unite(s.getUnite())
                                    .quantiteActuelle(quantite)
                                    .quantiteMin(min)
                                    .quantiteMax(s.getQuantiteMax())
                                    .pourcentageStock(s.getPourcentageStock())
                                    .statut(statut)
                                    .localisation(LocationDisplayHelper.normalizeCode(s.getLocalisation()))
                                    .quantitesParLocalisation(LocationDisplayHelper.normalizeDistribution(s.getQuantitesParLocalisation()))
                                    .lastUpdate(s.getLastUpdate())
                                    .build();
                        }
                ));
    }

    private BigDecimal getTotalStock(Map<String, StockInfo> stock) {
        if (stock == null || stock.isEmpty()) {
            return BigDecimal.ZERO;
        }
        return stock.values().stream()
                .map(s -> s.getQuantiteActuelle() != null ? s.getQuantiteActuelle() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private PricingInfoResponse toPricingResponse(ProductJpa product) {
        if (product.getPricingSchemaVersion() == null) {
            throw new IllegalStateException("Product pricing schema version is missing: " + product.getId());
        }
        if (product.getPricingSchemaVersion() == 2) {
            Money purchase = decodeMoney(product.getPrixAchatMinor(), product.getPrixAchatCurrency(),
                    product.getPrixAchatScale(), product.getPrixAchatBasis(), product.getPrixAchatScalePolicy());
            Money sale = decodeMoney(product.getPrixVenteMinor(), product.getPrixVenteCurrency(),
                    product.getPrixVenteScale(), product.getPrixVenteBasis(), product.getPrixVenteScalePolicy());
            return PricingInfoResponse.builder()
                    .pricingSchemaVersion(2)
                    .purchaseReferenceHt(toMoneyDto(purchase))
                    .saleReferenceTtc(toMoneyDto(sale))
                    .historicalLegacy(new ch.sghaier.mystocky.dto.produit.MoneyV2PricingResponse.HistoricalPricingSnapshot(
                            product.getPrixAchat() == null ? null : product.getPrixAchat().toPlainString(),
                            "LEGACY_UNKNOWN",
                            product.getPrixVente() == null ? null : product.getPrixVente().toPlainString(),
                            "HT", product.getDevise()))
                    .build();
        }
        if (product.getPricingSchemaVersion() != 1) {
            throw new IllegalStateException("Unsupported pricing schema version: "
                    + product.getPricingSchemaVersion());
        }
        BigDecimal prixAchat = product.getPrixAchat();
        BigDecimal prixVente = product.getPrixVente();
        BigDecimal tauxTva = product.getTauxTva();
        String devise = product.getDevise();
        BigDecimal normalizedAchat = normalizePricingScale(prixAchat);
        BigDecimal normalizedVente = normalizePricingScale(prixVente);
        BigDecimal normalizedTaux = normalizePricingScale(tauxTva);
        boolean tvaApplicable = PricingDomainService.isTaxApplicable(normalizedTaux);
        PricingDomainService.PriceCalculation calc = PricingDomainService.compute(
                normalizedAchat, normalizedVente, devise,
                false, tvaApplicable, normalizedTaux
        );
        return PricingInfoResponse.builder()
                .prixAchat(calc.prixAchat)
                .prixAchatHt(calc.prixAchatHt)
                .prixVente(calc.prixVente)
                .prixVenteTaxe(calc.prixVenteTaxe)
                .marge(calc.marge)
                .margePercentage(calc.margePercentage)
                .tvaInclusePrixAchat(calc.tvaInclusePrixAchat)
                .tvaApplicable(calc.tvaApplicable)
                .tauxTva(calc.tauxTva)
                .devise(calc.devise)
                .pricingSchemaVersion(1)
                .build();
    }

    private boolean isMoneyV2(ProductJpa product) {
        if (product.getPricingSchemaVersion() == null) {
            throw new IllegalStateException("Product pricing schema version is missing: " + product.getId());
        }
        return product.getPricingSchemaVersion() == 2;
    }

    private Money decodeMoney(Long amountMinor, String currency, Integer scale, String basis, String policy) {
        return MONEY_CODEC.decodeNullable(new MoneyPersistenceValue(amountMinor, currency, scale, basis, policy));
    }

    private ch.sghaier.mystocky.dto.produit.MoneyV2PriceDto toMoneyDto(Money money) {
        if (money == null) return null;
        MoneyPersistenceValue value = MONEY_CODEC.encode(money);
        return new ch.sghaier.mystocky.dto.produit.MoneyV2PriceDto(Long.toString(value.amountMinor()),
                value.currencyCode(), value.currencyScale(), value.priceBasis(), value.scalePolicyVersion());
    }

    private String resolveTaxName(String taxCode) {
        if (taxCode == null || taxCode.isBlank()) {
            return null;
        }
        try {
            FiscalLocalization localization = fiscalLocalizationRegistry.getEnabled().stream().findFirst().orElse(null);
            if (localization == null) return null;
            TaxProfile profile = localization.getActiveTaxProfile(java.time.LocalDate.now())
                    .orElseGet(() -> localization.getLatestTaxProfile().orElse(null));
            if (profile == null) return null;
            return profile.findTaxByCode(taxCode).map(TaxDefinition::name).orElse(null);
        } catch (Exception e) {
            return null;
        }
    }

    private static BigDecimal normalizePricingScale(BigDecimal value) {
        if (value == null) return null;
        value = value.stripTrailingZeros();
        return value.scale() < 0 ? value.setScale(0) : value;
    }
}
