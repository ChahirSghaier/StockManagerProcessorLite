package ch.sghaier.mystocky.pricing.domain.tax;

import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.fiscal.TaxScope;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Résolveur minimal de taxe d'achat autoritatif (ADR-010 / P2.3a).
 * Exige un taxCode produit obligatoire, un profil fiscal unique et effectif à la date métier,
 * et un scope compatible PURCHASE ou BOTH.
 * Rejette de façon déterministe toute absence, inactivité, incompatibilité ou ambiguïté, sans aucun fallback.
 */
public final class AuthoritativePurchaseTaxResolver {

    /**
     * Résout la taxe d'achat applicable parmi un ensemble de profils candidats.
     * Exige exactement un profil effectif pour la date demandée (rejet strict si 0 ou > 1).
     */
    public ResolvedPurchaseTax resolve(
            Collection<TaxProfile> candidateProfiles,
            String taxCode,
            LocalDate businessDate
    ) {
        if (candidateProfiles == null || candidateProfiles.isEmpty()) {
            throw new TaxResolutionException("Aucun profil fiscal candidat fourni");
        }
        if (businessDate == null) {
            throw new TaxResolutionException("La date d'opération fiscale est obligatoire");
        }

        List<TaxProfile> effectiveProfiles = candidateProfiles.stream()
                .filter(p -> p != null && p.isEffectiveAt(businessDate))
                .toList();

        if (effectiveProfiles.isEmpty()) {
            throw new TaxResolutionException("Aucun profil fiscal effectif à la date : " + businessDate);
        }
        if (effectiveProfiles.size() > 1) {
            throw new TaxResolutionException("Ambiguïté fiscale : plusieurs profils effectifs à la date "
                    + businessDate + " (" + effectiveProfiles.size() + " profils trouvés)");
        }

        TaxProfile profile = effectiveProfiles.get(0);

        if (taxCode == null || taxCode.isBlank()) {
            throw new TaxResolutionException("Le taxCode produit est obligatoire; aucun fallback autorisé");
        }

        Optional<TaxDefinition> taxOpt = profile.findTaxByCode(taxCode);
        if (taxOpt.isEmpty()) {
            throw new TaxResolutionException("Code taxe inconnu dans le profil autoritatif '" + profile.id() + "' : " + taxCode);
        }

        TaxDefinition tax = taxOpt.get();
        if (!tax.active()) {
            throw new TaxResolutionException("Code taxe inactif dans le profil autoritatif : " + taxCode);
        }
        if (!tax.isApplicableAt(businessDate)) {
            throw new TaxResolutionException("Code taxe non applicable à la date " + businessDate + " : " + taxCode);
        }

        if (tax.scope() != TaxScope.PURCHASE && tax.scope() != TaxScope.BOTH) {
            throw new TaxResolutionException("Scope de taxe incompatible pour l'achat : " + tax.scope() + " (requis PURCHASE ou BOTH)");
        }

        return new ResolvedPurchaseTax(
                tax.code(),
                tax.rate(),
                tax.scope(),
                profile.id(),
                tax.effectiveFrom(),
                tax.effectiveTo()
        );
    }

    /**
     * Surcharge de commodité lorsqu'un profil unique est fourni.
     */
    public ResolvedPurchaseTax resolve(TaxProfile singleProfile, String taxCode, LocalDate businessDate) {
        return resolve(singleProfile == null ? List.of() : List.of(singleProfile), taxCode, businessDate);
    }

    /**
     * Projette le TTC agent à partir du montant HT de référence stocké.
     * Le montant HT stocké d'origine reste strictement intact.
     * Le calcul n'utilise aucun flottant double et respecte la canonicalisation exacte sans arrondi implicite.
     */
    public Money projectAgentPurchaseTtc(
            Money purchasePriceHt,
            ResolvedPurchaseTax tax,
            MoneyCanonicalizer canonicalizer
    ) {
        Objects.requireNonNull(purchasePriceHt, "purchasePriceHt is required");
        Objects.requireNonNull(tax, "tax is required");
        Objects.requireNonNull(canonicalizer, "canonicalizer is required");

        if (purchasePriceHt.priceBasis() != PriceBasis.HT) {
            throw new IllegalArgumentException("Le prix d'achat de référence doit être en base HT, reçu : "
                    + purchasePriceHt.priceBasis());
        }

        BigDecimal multiplier = BigDecimal.ONE.add(tax.rate());
        BigDecimal rawTtc = purchasePriceHt.amount().multiply(multiplier);

        BigDecimal normalizedTtc = rawTtc.stripTrailingZeros();
        if (normalizedTtc.scale() < 0) {
            normalizedTtc = normalizedTtc.setScale(0);
        }

        Money uncanonicalized = new Money(normalizedTtc, purchasePriceHt.currency(), PriceBasis.TTC);
        return canonicalizer.canonicalizeExact(uncanonicalized);
    }
}
