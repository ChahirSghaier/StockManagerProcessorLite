package ch.sghaier.mystocky.fiscal.tax;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.fiscal.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Moteur applicatif fiscal autoritatif (S20.2-A).
 * Calcule les taxes ligne par ligne à haute précision de travail avec arrondi contractuel,
 * gère les positions fiscales (droit commun, exonération, export),
 * et agrège les récapitulatifs fiscaux multi-taux d'une pièce commerciale.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class TaxApplicationService {

    private static final int WORKING_SCALE = 10;
    private static final String DEFAULT_COUNTRY = "TN";

    private final FiscalLocalizationRegistry fiscalLocalizationRegistry;
    private final JpaCompanySettingsRepository companySettingsRepository;

    /**
     * Résout le profil fiscal actif de l'entreprise à la date spécifiée.
     */
    public TaxProfile resolveActiveCompanyTaxProfile(LocalDate date) {
        String fiscalCountry = companySettingsRepository.findAll().stream().findFirst()
                .map(CompanySettingsJpa::getFiscalCountry)
                .filter(c -> c != null && !c.isBlank())
                .orElse(DEFAULT_COUNTRY);

        FiscalLocalization localization = fiscalLocalizationRegistry.resolve(fiscalCountry);
        return localization.getActiveTaxProfile(date != null ? date : LocalDate.now())
                .orElseThrow(() -> new FiscalLocalizationException(
                        "Aucun profil fiscal actif trouvé pour le pays " + fiscalCountry + " à la date " + date));
    }

    /**
     * Résout la taxe applicable pour un code taxe donné, adaptée par la position fiscale.
     */
    public TaxDefinition resolveTax(String taxCode, TaxProfile profile, FiscalPosition position) {
        Objects.requireNonNull(profile, "TaxProfile cannot be null");
        FiscalPosition pos = position != null ? position : FiscalPosition.STANDARD;

        TaxDefinition baseTax;
        if (taxCode == null || taxCode.isBlank()) {
            baseTax = profile.getDefaultSalesTax()
                    .orElseThrow(() -> new FiscalLocalizationException("Aucune taxe par défaut configurée dans le profil " + profile.id()));
        } else {
            baseTax = profile.findTaxByCode(taxCode)
                    .orElseThrow(() -> new FiscalLocalizationException("Code taxe inconnu dans le profil " + profile.id() + " : " + taxCode));
        }

        return pos.mapTax(baseTax, profile);
    }

    /**
     * Calcule la taxe d'une ligne commerciale à haute précision avec application de la politique d'arrondi contractuelle.
     */
    public AppliedTax calculateLineTax(
            BigDecimal unitPrice,
            double quantity,
            TaxDefinition tax,
            boolean priceIncludesTax,
            RoundingPolicy roundingPolicy
    ) {
        Objects.requireNonNull(tax, "TaxDefinition cannot be null");
        RoundingPolicy policy = roundingPolicy != null ? roundingPolicy : RoundingPolicy.DEFAULT_TN;

        BigDecimal safeUnitPrice = unitPrice != null ? unitPrice : BigDecimal.ZERO;
        BigDecimal safeQty = BigDecimal.valueOf(Math.max(0d, quantity));
        BigDecimal rate = tax.rate();

        if (safeUnitPrice.compareTo(BigDecimal.ZERO) == 0 || safeQty.compareTo(BigDecimal.ZERO) == 0 || rate.compareTo(BigDecimal.ZERO) == 0) {
            BigDecimal base = policy.round(safeUnitPrice.multiply(safeQty));
            BigDecimal taxAmt = BigDecimal.ZERO.setScale(policy.scale(), policy.roundingMode());
            return new AppliedTax(tax.code(), tax.name(), rate, base, taxAmt, priceIncludesTax);
        }

        if (priceIncludesTax) {
            // Prix unitaire TTC saisi (ex: caisse POS / commerce de détail)
            BigDecimal grossTtc = safeUnitPrice.multiply(safeQty);
            BigDecimal onePlusRate = BigDecimal.ONE.add(rate);
            BigDecimal grossHt = grossTtc.divide(onePlusRate, WORKING_SCALE, RoundingMode.HALF_UP);

            BigDecimal roundedTtc = policy.round(grossTtc);
            BigDecimal roundedHt = policy.round(grossHt);
            // Garantit l'égalité arithmétique exacte HT + Tax = TTC
            BigDecimal roundedTax = roundedTtc.subtract(roundedHt);

            return new AppliedTax(tax.code(), tax.name(), rate, roundedHt, roundedTax, true);
        } else {
            // Prix unitaire HT saisi (ex: devis B2B / facturation en gros)
            BigDecimal grossHt = safeUnitPrice.multiply(safeQty);
            BigDecimal grossTax = grossHt.multiply(rate);

            BigDecimal roundedHt = policy.round(grossHt);
            BigDecimal roundedTax = policy.round(grossTax);

            return new AppliedTax(tax.code(), tax.name(), rate, roundedHt, roundedTax, false);
        }
    }

    /**
     * Agrège une liste de taxes de lignes en un résultat fiscal complet avec ventilation par taux (TaxSummary).
     */
    public TaxCalculationResult computeTaxSummary(List<AppliedTax> lineTaxes, RoundingPolicy roundingPolicy) {
        if (lineTaxes == null || lineTaxes.isEmpty()) {
            RoundingPolicy policy = roundingPolicy != null ? roundingPolicy : RoundingPolicy.DEFAULT_TN;
            BigDecimal zero = BigDecimal.ZERO.setScale(policy.scale(), policy.roundingMode());
            return new TaxCalculationResult(List.of(), zero, zero, zero, List.of());
        }

        RoundingPolicy policy = roundingPolicy != null ? roundingPolicy : RoundingPolicy.DEFAULT_TN;

        // Groupement par taxCode (et préservation de l'ordre d'apparition)
        Map<String, List<AppliedTax>> byTaxCode = lineTaxes.stream()
                .collect(Collectors.groupingBy(AppliedTax::taxCode, LinkedHashMap::new, Collectors.toList()));

        List<TaxSummaryLine> summaryLines = new ArrayList<>();
        BigDecimal totalHt = BigDecimal.ZERO;
        BigDecimal totalTax = BigDecimal.ZERO;

        for (Map.Entry<String, List<AppliedTax>> entry : byTaxCode.entrySet()) {
            List<AppliedTax> taxes = entry.getValue();
            AppliedTax first = taxes.get(0);

            BigDecimal groupBase = BigDecimal.ZERO;
            BigDecimal groupTax = BigDecimal.ZERO;

            for (AppliedTax t : taxes) {
                groupBase = groupBase.add(t.taxableBase());
                groupTax = groupTax.add(t.taxAmount());
            }

            summaryLines.add(new TaxSummaryLine(
                    first.taxCode(),
                    first.name(),
                    first.rate(),
                    policy.round(groupBase),
                    policy.round(groupTax)
            ));

            totalHt = totalHt.add(groupBase);
            totalTax = totalTax.add(groupTax);
        }

        // Tri des lignes récapitulatives par taux décroissant
        summaryLines.sort(Comparator.comparing(TaxSummaryLine::rate).reversed());

        BigDecimal roundedTotalHt = policy.round(totalHt);
        BigDecimal roundedTotalTax = policy.round(totalTax);
        BigDecimal roundedTotalTtc = roundedTotalHt.add(roundedTotalTax);

        return new TaxCalculationResult(
                List.copyOf(lineTaxes),
                roundedTotalHt,
                roundedTotalTax,
                roundedTotalTtc,
                List.copyOf(summaryLines)
        );
    }
}
