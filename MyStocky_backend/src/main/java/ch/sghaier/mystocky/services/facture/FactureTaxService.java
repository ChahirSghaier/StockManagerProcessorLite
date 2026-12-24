package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.NouveauProduitFacture;
import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.fiscal.tax.FiscalPosition;
import ch.sghaier.mystocky.fiscal.tax.TaxApplicationService;
import ch.sghaier.mystocky.pricing.model.PricingInfo;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Prépare le contexte fiscal des lignes de facture avant calcul canonique.
 * <p>
 * Résout le {@code taxCode} depuis le produit ({@code ProductJpa.taxCode})
 * et utilise {@code TaxApplicationService} pour obtenir le {@code TaxDefinition}
 * canonical. Plus aucun reverse-engineering depuis un taux numérique.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class FactureTaxService {

    private final JpaProductRepository jpaProductRepository;
    private final TaxApplicationService taxApplicationService;

    public void prepareForRequest(Facture facture, CreateFactureRequest request) {
        Boolean persistedApplicable = facture != null && facture.getId() != null
                ? facture.getTvaApplicable()
                : null;
        BigDecimal persistedRate = facture != null && facture.getId() != null
                ? facture.getTauxTva()
                : null;
        // S20.2-D2: Tax is resolved from Product.taxCode — request-level tax fields removed.
        // Fallback to persisted rate only (for draft updates).
        boolean defaultApplicable = persistedApplicable != null ? Boolean.TRUE.equals(persistedApplicable) : true;
        BigDecimal defaultRate = persistedRate;
        applyTaxContext(facture, defaultApplicable, defaultRate);
    }

    public void prepareForPersistedFacture(Facture facture) {
        if (facture == null) {
            return;
        }
        if (!FactureStatus.EN_ATTENTE.equals(facture.getStatut())) {
            return;
        }
        if (facture.isLegacyFinancialSnapshot()) {
            return;
        }

        boolean defaultApplicable = resolveInvoiceTaxable(
                facture.getTvaApplicable(),
                Boolean.TRUE,
                facture.getTva()
        );
        BigDecimal defaultRate = normalizeRate(
                facture != null ? facture.getTauxTva() : null,
                null,
                defaultApplicable
        );
        applyTaxContext(facture, defaultApplicable, defaultRate);
    }

    public void prepareForAgentRequest(Facture facture, Boolean tvaApplicable, BigDecimal tauxTva) {
        boolean defaultApplicable = resolveInvoiceTaxable(tvaApplicable, facture != null ? facture.getTvaApplicable() : null, null);
        BigDecimal defaultRate = normalizeRate(tauxTva, facture != null ? facture.getTauxTva() : null, defaultApplicable);
        applyTaxContext(facture, defaultApplicable, defaultRate);
    }

    private void applyTaxContext(Facture facture, boolean defaultApplicable, BigDecimal defaultRate) {
        if (facture == null) {
            return;
        }

        List<LigneFacture> lignes = facture.getLignes();
        if (lignes == null || lignes.isEmpty()) {
            facture.setTvaApplicable(defaultApplicable);
            facture.setTauxTva(defaultApplicable ? defaultRate : BigDecimal.ZERO);
            return;
        }

        TaxProfile profile = resolveActiveTaxProfile();
        boolean anyTaxableLine = false;

        for (LigneFacture ligne : lignes) {
            if (ligne == null) {
                continue;
            }

            LineTaxContext context = resolveLineTaxContext(facture, ligne, defaultApplicable, defaultRate);
            ligne.setTvaApplicable(context.tvaApplicable());
            ligne.setTauxTva(context.tauxTva());
            ligne.setPrixTtcSaisi(context.prixTtcSaisi());

            // S20.2-D1: Resolve canonical tax from TaxProfile — no reverse-engineering
            TaxDefinition taxDef = resolveTaxDefinition(context.taxCode(), profile, context.tvaApplicable());
            ligne.setTaxCode(taxDef.code());
            ligne.setTaxName(taxDef.name());
            ligne.setTaxRate(taxDef.rate());
            ligne.setTaxIncludedInPrice(context.prixTtcSaisi());

            if (Boolean.TRUE.equals(context.tvaApplicable())) {
                anyTaxableLine = true;
            }
        }

        facture.setTvaApplicable(anyTaxableLine);
        facture.setTauxTva(anyTaxableLine
                ? lignes.stream()
                        .filter(l -> l != null && Boolean.TRUE.equals(l.getTvaApplicable()))
                        .map(LigneFacture::getTauxTva)
                        .filter(r -> r != null && r.compareTo(BigDecimal.ZERO) > 0)
                        .findFirst()
                        .orElse(null)
                : BigDecimal.ZERO);
    }

    /**
     * Résout le TaxDefinition canonique depuis le taxCode du produit via TaxApplicationService.
     * Plus aucun reverse-engineering depuis un taux numérique.
     */
    private TaxDefinition resolveTaxDefinition(String taxCode, TaxProfile profile, Boolean tvaApplicable) {
        if (!Boolean.TRUE.equals(tvaApplicable)) {
            return resolveExoneratedTax(profile);
        }
        if (profile == null) {
            log.warn("No TaxProfile available — falling back to default sales tax for taxCode={}", taxCode);
            return taxApplicationService.resolveTax(taxCode, resolveActiveTaxProfile(), FiscalPosition.STANDARD);
        }
        return taxApplicationService.resolveTax(taxCode, profile, FiscalPosition.STANDARD);
    }

    private TaxDefinition resolveExoneratedTax(TaxProfile profile) {
        if (profile != null) {
            return profile.findTaxByCode("EXO_0")
                    .orElseGet(() -> taxApplicationService.resolveTax("EXO_0", profile, FiscalPosition.STANDARD));
        }
        TaxProfile fallback = resolveActiveTaxProfile();
        return fallback.findTaxByCode("EXO_0")
                .orElseThrow(() -> new IllegalStateException("EXO_0 tax not found in fallback profile"));
    }

    private TaxProfile resolveActiveTaxProfile() {
        return taxApplicationService.resolveActiveCompanyTaxProfile(null);
    }

    private LineTaxContext resolveLineTaxContext(
            Facture facture,
            LigneFacture ligne,
            boolean defaultApplicable,
            BigDecimal defaultRate
    ) {
        if (ligne == null) {
            return new LineTaxContext(null, defaultApplicable, defaultApplicable ? defaultRate : BigDecimal.ZERO, false);
        }

        if (TypeFacture.VENTE.equals(facture.getType())) {
            PricingInfo pricing = findPricing(ligne.getProduitId());
            Boolean salePriceIncludesTax = ligne.getPrixTtcSaisi() != null
                    ? ligne.getPrixTtcSaisi()
                    : ligne.getTaxIncludedInPrice();
            return buildContextFromPricing(
                    pricing,
                    defaultApplicable,
                    defaultRate,
                    false,
                    salePriceIncludesTax
            );
        }

        if (TypeFacture.ACHAT.equals(facture.getType())) {
            NouveauProduitFacture nouveauProduit = ligne.getNouveauProduit();
            if (nouveauProduit != null) {
                boolean taxable = resolveBoolean(nouveauProduit.getTvaApplicable(), defaultApplicable);
                BigDecimal rate = normalizeRate(nouveauProduit.getTauxTva(), defaultRate, taxable);
                boolean prixTtcSaisi = Boolean.TRUE.equals(nouveauProduit.getTvaInclusePrixAchat()) && taxable;
                return new LineTaxContext(null, taxable, rate, prixTtcSaisi);
            }

            PricingInfo pricing = findPricing(ligne.getProduitId());
            return buildContextFromPricing(pricing, defaultApplicable, defaultRate, true, null);
        }

        return new LineTaxContext(null, defaultApplicable, defaultApplicable ? defaultRate : BigDecimal.ZERO, false);
    }

    private LineTaxContext buildContextFromPricing(
            PricingInfo pricing,
            boolean defaultApplicable,
            BigDecimal defaultRate,
            boolean purchaseFlow,
            Boolean explicitSalePriceBasis
    ) {
        boolean taxable = resolveBoolean(pricing != null ? pricing.getTvaApplicable() : null, defaultApplicable);
        BigDecimal rate = normalizeRate(pricing != null ? pricing.getTauxTva() : null, defaultRate, taxable);
        String taxCode = pricing != null ? pricing.getTaxCode() : null;
        boolean prixTtcSaisi;
        if (purchaseFlow) {
            prixTtcSaisi = Boolean.TRUE.equals(pricing != null ? pricing.getTvaInclusePrixAchat() : null) && taxable;
        } else {
            prixTtcSaisi = explicitSalePriceBasis != null
                    ? explicitSalePriceBasis
                    : taxable;
        }
        return new LineTaxContext(taxCode, taxable, rate, prixTtcSaisi);
    }

    private PricingInfo findPricing(String produitId) {
        String normalizedId = produitId == null ? "" : produitId.trim();
        if (normalizedId.isEmpty()) {
            return null;
        }
        return jpaProductRepository.findById(normalizedId)
                .map(this::toPricingInfo)
                .orElse(null);
    }

    /**
     * S20.2-D1: Passes through ProductJpa.taxCode — the canonical tax identity.
     */
    private PricingInfo toPricingInfo(ProductJpa jpa) {
        PricingInfo pi = new PricingInfo();
        pi.setPrixAchat(jpa.getPrixAchat());
        pi.setPrixVente(jpa.getPrixVente());
        pi.setTauxTva(jpa.getTauxTva());
        if (jpa.getTaxCode() != null && !jpa.getTaxCode().isBlank()) {
            pi.setTvaApplicable(!"EXO_0".equals(jpa.getTaxCode()));
        } else if (jpa.getTauxTva() != null) {
            pi.setTvaApplicable(jpa.getTauxTva().compareTo(BigDecimal.ZERO) > 0);
        }
        pi.setTaxCode(jpa.getTaxCode());
        return pi;
    }

    private boolean resolveInvoiceTaxable(Boolean primary, Boolean fallback, BigDecimal tvaAmount) {
        if (primary != null) {
            return Boolean.TRUE.equals(primary);
        }
        if (fallback != null) {
            return Boolean.TRUE.equals(fallback);
        }
        return tvaAmount != null && tvaAmount.compareTo(BigDecimal.ZERO) > 0;
    }

    private boolean resolveBoolean(Boolean primary, boolean fallback) {
        return primary != null ? Boolean.TRUE.equals(primary) : fallback;
    }

    private BigDecimal normalizeRate(BigDecimal primary, BigDecimal fallback, boolean taxable) {
        if (!taxable) {
            return BigDecimal.ZERO;
        }

        BigDecimal candidate = primary != null ? primary : fallback;
        if (candidate == null || candidate.compareTo(BigDecimal.ZERO) <= 0) {
            return null;
        }

        if (candidate.compareTo(BigDecimal.ONE) > 0) {
            candidate = candidate.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP);
        }
        return candidate;
    }

    private record LineTaxContext(
            String taxCode,
            Boolean tvaApplicable,
            BigDecimal tauxTva,
            Boolean prixTtcSaisi
    ) {
    }
}
