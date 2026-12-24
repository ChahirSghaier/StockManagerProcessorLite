package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.entities.facture.AppliedTaxLine;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.TaxTreatment;
import ch.sghaier.mystocky.entities.facture.TaxCalculationSnapshot;
import ch.sghaier.mystocky.fiscal.RoundingPolicy;
import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.fiscal.tax.AppliedTax;
import ch.sghaier.mystocky.fiscal.tax.FiscalPosition;
import ch.sghaier.mystocky.fiscal.tax.TaxApplicationService;
import ch.sghaier.mystocky.fiscal.tax.TaxCalculationResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class FactureTotalsService {

    public static final int MONEY_SCALE = 3;

    private final TaxApplicationService taxApplicationService;

    public void applyPersistentTotalsFromRequest(Facture facture, CreateFactureRequest request) {
        applyPersistentTotalsFromRequest(
                facture,
                request != null ? request.getMontantHT() : null,
                request != null ? request.getTva() : null,
                request != null ? request.getMontantTTC() : null
        );
    }

    public void applyPersistentTotalsFromRequest(
            Facture facture,
            BigDecimal amountHt,
            BigDecimal tax,
            BigDecimal amountTtc
    ) {
        if (facture == null) {
            return;
        }

        if (hasMeaningfulLines(facture)) {
            recomputeFromLines(facture);
            return;
        }

        applyManualTotals(
                facture,
                amountHt,
                tax,
                amountTtc
        );
    }

    public void refreshPersistentTotals(Facture facture) {
        if (facture == null) {
            return;
        }

        if (facture.isLegacyFinancialSnapshot()) {
            return;
        }

        if (hasMeaningfulLines(facture)) {
            recomputeFromLines(facture);
            return;
        }

        applyManualTotals(facture, facture.getMontantHT(), facture.getTva(), facture.getMontantTTC());
    }

    public void refreshPersistentTotals(Facture facture, BigDecimal tvaRate) {
        if (facture == null) {
            return;
        }
        if (facture.isLegacyFinancialSnapshot()) {
            return;
        }

        facture.setTvaApplicable(tvaRate != null && tvaRate.compareTo(BigDecimal.ZERO) > 0);
        facture.setTauxTva(normalizeRate(tvaRate));

        if (hasMeaningfulLines(facture)) {
            recomputeFromLines(facture);
            return;
        }

        applyManualTotals(facture, facture.getMontantHT(), facture.getTva(), facture.getMontantTTC());
    }

    /**
     * Recalcule les totaux de la facture à partir des lignes en utilisant
     * le moteur fiscal canonique ({@code TaxApplicationService}).
     * <p>
     * Pour chaque ligne :
     * <ol>
     *   <li>Résolution du {@code TaxDefinition} depuis le {@code taxCode} de la ligne</li>
     *   <li>Calcul via {@code TaxApplicationService.calculateLineTax()}</li>
     *   <li>Stockage du snapshot {@code AppliedTaxLine} sur la ligne</li>
     * </ol>
     * <p>
     * Ensuite, agrégation en {@code InvoiceTaxSummary} et calcul des totaux.
     */
    private void recomputeFromLines(Facture facture) {
        List<LigneFacture> lignes = facture.getLignes();
        if (lignes == null) {
            facture.setLignes(new ArrayList<>());
            lignes = facture.getLignes();
        }

        TaxProfile profile = resolveActiveTaxProfile();
        RoundingPolicy roundingPolicy = resolveRoundingPolicy(profile);
        FiscalPosition position = FiscalPosition.STANDARD;

        List<AppliedTax> rawLineTaxes = new ArrayList<>();
        List<LigneFacture> appliedLines = new ArrayList<>();

        for (LigneFacture ligne : lignes) {
            if (ligne == null) {
                continue;
            }

            BigDecimal prixUnitaire = normalizeAmount(ligne.getPrixUnitaire());
            ligne.setPrixUnitaire(prixUnitaire == null ? BigDecimal.ZERO : prixUnitaire);
            BigDecimal quantite = normalizePositiveQuantity(ligne.getQuantite());

            String explicitTaxCode = ligne.getTaxCode();
            String taxCode = resolveTaxCode(ligne, profile);
            boolean prixTtcSaisi = Boolean.TRUE.equals(ligne.getPrixTtcSaisi()) || Boolean.TRUE.equals(ligne.getTaxIncludedInPrice());

            TaxDefinition taxDef = taxApplicationService.resolveTax(taxCode, profile, position);

            AppliedTax appliedTax = taxApplicationService.calculateLineTax(
                    ligne.getPrixUnitaire(),
                    quantite.doubleValue(),
                    taxDef,
                    prixTtcSaisi,
                    roundingPolicy
            );

            AppliedTaxLine snapshot = toSnapshot(appliedTax);
            TaxTreatment taxTreatment = resolveTaxTreatment(
                    explicitTaxCode,
                    ligne.getTvaApplicable(),
                    taxDef
            );
            ligne.setAppliedTaxLine(snapshot);
            ligne.setTaxCode(appliedTax.taxCode());
            ligne.setTaxName(appliedTax.name());
            ligne.setTaxRate(appliedTax.rate());
            ligne.setTaxIncludedInPrice(appliedTax.includedInPrice());
            ligne.setTaxTreatment(taxTreatment);

            ligne.setNetHT(roundToMoney(appliedTax.taxableBase()));
            ligne.setVatAmount(roundToMoney(appliedTax.taxAmount()));
            ligne.setTotalTTC(roundToMoney(appliedTax.totalTTC()));
            ligne.setSousTotal(roundToMoney(appliedTax.taxableBase()));
            ligne.setPrixUnitHT(roundToMoney(appliedTax.taxableBase().divide(
                    BigDecimal.valueOf(Math.max(1d, quantite.doubleValue())),
                    MONEY_SCALE, RoundingMode.HALF_UP)));
            ligne.setGrossHT(roundToMoney(appliedTax.taxableBase()));

            rawLineTaxes.add(appliedTax);
            appliedLines.add(ligne);
        }

        TaxCalculationResult result = taxApplicationService.computeTaxSummary(rawLineTaxes, roundingPolicy);

        List<InvoiceTaxSummary> summary = toInvoiceSummary(rawLineTaxes, appliedLines);
        facture.setTaxSummary(summary);
        facture.setTaxCalculationSnapshot(toSnapshot(result, summary));

        facture.setMontantHT(roundToMoney(result.totalHT()));
        facture.setTva(roundToMoney(result.totalTax()));
        facture.setMontantTTC(roundToMoney(result.totalTTC()));
        facture.setTvaApplicable(result.totalTax().compareTo(BigDecimal.ZERO) > 0);
        facture.setTauxTva(extractEffectiveRate(summary));
        facture.setDateModification(LocalDateTime.now());
        facture.setLegacyFinancialSnapshot(false);
    }

    private TaxProfile resolveActiveTaxProfile() {
        try {
            return taxApplicationService.resolveActiveCompanyTaxProfile(null);
        } catch (Exception e) {
            log.warn("Failed to resolve active tax profile, using fallback: {}", e.getMessage());
            return null;
        }
    }

    private RoundingPolicy resolveRoundingPolicy(TaxProfile profile) {
        return RoundingPolicy.DEFAULT_TN;
    }

    private String resolveTaxCode(LigneFacture ligne, TaxProfile profile) {
        if (ligne.getTaxCode() != null && !ligne.getTaxCode().isBlank()) {
            return ligne.getTaxCode();
        }

        boolean taxable = Boolean.TRUE.equals(ligne.getTvaApplicable());
        if (!taxable) {
            return "EXO_0";
        }

        if (profile != null) {
            return profile.getDefaultSalesTax()
                    .map(TaxDefinition::code)
                    .orElse("TVA_19");
        }

        return "TVA_19";
    }

    private AppliedTaxLine toSnapshot(AppliedTax applied) {
        return new AppliedTaxLine(
                applied.taxCode(),
                applied.name(),
                applied.rate(),
                applied.taxableBase(),
                applied.taxAmount(),
                applied.includedInPrice()
        );
    }

    private List<InvoiceTaxSummary> toInvoiceSummary(List<AppliedTax> appliedTaxes, List<LigneFacture> lignes) {
        Map<SummaryKey, SummaryAccumulator> grouped = new LinkedHashMap<>();
        for (int i = 0; i < appliedTaxes.size(); i++) {
            AppliedTax applied = appliedTaxes.get(i);
            LigneFacture ligne = lignes.get(i);
            SummaryKey key = new SummaryKey(applied.taxCode(), ligne.getTaxTreatment());
            SummaryAccumulator accumulator = grouped.computeIfAbsent(
                    key,
                    ignored -> new SummaryAccumulator(applied.name(), applied.rate())
            );
            accumulator.taxableBase = accumulator.taxableBase.add(applied.taxableBase());
            accumulator.taxAmount = accumulator.taxAmount.add(applied.taxAmount());
            accumulator.lineCount++;
        }

        return grouped.entrySet().stream()
                .map(entry -> new InvoiceTaxSummary(
                        entry.getKey().taxCode(),
                        entry.getValue().name,
                        entry.getValue().rate,
                        roundToMoney(entry.getValue().taxableBase),
                        roundToMoney(entry.getValue().taxAmount),
                        entry.getValue().lineCount,
                        entry.getKey().taxTreatment()
                ))
                .sorted(Comparator.comparing(InvoiceTaxSummary::taxRate).reversed()
                        .thenComparing(InvoiceTaxSummary::taxCode)
                        .thenComparing(summary -> summary.taxTreatment().ordinal()))
                .toList();
    }

    TaxTreatment resolveTaxTreatment(
            String explicitTaxCode,
            Boolean tvaApplicable,
            TaxDefinition taxDefinition
    ) {
        if ("EXO_0".equals(explicitTaxCode)) {
            return TaxTreatment.EXEMPT;
        }
        if (explicitTaxCode != null && !explicitTaxCode.isBlank()) {
            return taxDefinition.rate().compareTo(BigDecimal.ZERO) == 0
                    ? TaxTreatment.ZERO_RATED
                    : TaxTreatment.TAXABLE;
        }
        if (!Boolean.TRUE.equals(tvaApplicable)) {
            return TaxTreatment.NOT_APPLICABLE;
        }
        if ("EXO_0".equals(taxDefinition.code())) {
            return TaxTreatment.EXEMPT;
        }
        return taxDefinition.rate().compareTo(BigDecimal.ZERO) == 0
                ? TaxTreatment.ZERO_RATED
                : TaxTreatment.TAXABLE;
    }

    private TaxCalculationSnapshot toSnapshot(TaxCalculationResult result, List<InvoiceTaxSummary> summary) {
        List<AppliedTaxLine> lineTaxes = new ArrayList<>();
        for (AppliedTax tax : result.lineTaxes()) {
            lineTaxes.add(toSnapshot(tax));
        }
        return new TaxCalculationSnapshot(lineTaxes, summary, result.totalHT(), result.totalTax(), result.totalTTC());
    }

    private BigDecimal extractEffectiveRate(List<InvoiceTaxSummary> summary) {
        if (summary == null || summary.isEmpty()) {
            return BigDecimal.ZERO;
        }
        for (InvoiceTaxSummary line : summary) {
            if (line.taxRate().compareTo(BigDecimal.ZERO) > 0) {
                return line.taxRate();
            }
        }
        return BigDecimal.ZERO;
    }

    private void applyManualTotals(Facture facture, BigDecimal montantHt, BigDecimal tva, BigDecimal montantTtc) {
        boolean tvaApplicable = Boolean.TRUE.equals(facture.getTvaApplicable());
        BigDecimal rate = normalizeRate(facture.getTauxTva());
        BigDecimal normalizedHt = normalizeAmount(montantHt);
        BigDecimal normalizedTva = normalizeAmount(tva);
        BigDecimal normalizedTtc = normalizeAmount(montantTtc);

        if (normalizedHt == null && normalizedTva == null && normalizedTtc == null) {
            normalizedHt = BigDecimal.ZERO;
            normalizedTva = BigDecimal.ZERO;
            normalizedTtc = BigDecimal.ZERO;
        } else if (normalizedHt != null && normalizedTva != null && normalizedTtc != null) {
            normalizedHt = roundToMoney(normalizedHt);
            normalizedTva = roundToMoney(normalizedTva);
            normalizedTtc = roundToMoney(normalizedTtc);
            if (normalizedHt.add(normalizedTva).compareTo(normalizedTtc) != 0) {
                throw new IllegalArgumentException("Manual invoice totals must satisfy HT + VAT = TTC");
            }
        } else if (normalizedHt != null && normalizedTtc != null && normalizedTva == null) {
            normalizedHt = roundToMoney(normalizedHt);
            normalizedTtc = roundToMoney(normalizedTtc);
            normalizedTva = roundToMoney(normalizedTtc.subtract(normalizedHt));
            if (normalizedTva.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Manual invoice TTC cannot be lower than HT");
            }
        } else {
            if (normalizedTtc != null) {
                normalizedTtc = roundToMoney(normalizedTtc);
                if (tvaApplicable && rate.compareTo(BigDecimal.ZERO) > 0) {
                    normalizedHt = roundToMoney(normalizedTtc.divide(
                            BigDecimal.ONE.add(rate), MONEY_SCALE, RoundingMode.HALF_UP));
                    normalizedTva = roundToMoney(normalizedTtc.subtract(normalizedHt));
                } else {
                    normalizedHt = normalizedTtc;
                    normalizedTva = BigDecimal.ZERO;
                }
            } else if (normalizedHt != null) {
                normalizedHt = roundToMoney(normalizedHt);
                normalizedTva = tvaApplicable && rate.compareTo(BigDecimal.ZERO) > 0
                        ? roundToMoney(normalizedHt.multiply(rate))
                        : BigDecimal.ZERO;
                normalizedTtc = normalizedHt.add(normalizedTva);
            } else {
                throw new IllegalArgumentException("Manual invoice totals require an HT or TTC amount");
            }
        }

        facture.setMontantHT(normalizedHt);
        facture.setTva(normalizedTva);
        facture.setMontantTTC(normalizedTtc);
        facture.setTvaApplicable(tvaApplicable && normalizedTva.compareTo(BigDecimal.ZERO) > 0);
        facture.setTauxTva(Boolean.TRUE.equals(facture.getTvaApplicable()) ? rate : BigDecimal.ZERO);
        facture.setDateModification(LocalDateTime.now());
        facture.setLegacyFinancialSnapshot(false);
    }

    private boolean hasMeaningfulLines(Facture facture) {
        List<LigneFacture> lignes = facture.getLignes();
        if (lignes == null || lignes.isEmpty()) {
            return false;
        }
        return lignes.stream().anyMatch(ligne -> ligne != null);
    }

    private BigDecimal normalizeRate(BigDecimal tvaRate) {
        if (tvaRate == null || tvaRate.compareTo(BigDecimal.ZERO) < 0) {
            return BigDecimal.ZERO;
        }
        if (tvaRate.compareTo(BigDecimal.ONE) > 0) {
            return tvaRate.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP);
        }
        return tvaRate;
    }

    private BigDecimal normalizeAmount(BigDecimal value) {
        if (value == null) {
            return null;
        }
        if (value.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Manual invoice amounts cannot be negative");
        }
        return value;
    }

    private BigDecimal normalizePositiveQuantity(Double value) {
        if (value == null || value <= 0d) {
            return BigDecimal.ZERO;
        }
        return BigDecimal.valueOf(value);
    }

    private BigDecimal roundToMoney(BigDecimal value) {
        if (value == null) {
            return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        return value.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    private record SummaryKey(String taxCode, TaxTreatment taxTreatment) {
    }

    private static final class SummaryAccumulator {
        private final String name;
        private final BigDecimal rate;
        private BigDecimal taxableBase = BigDecimal.ZERO;
        private BigDecimal taxAmount = BigDecimal.ZERO;
        private int lineCount;

        private SummaryAccumulator(String name, BigDecimal rate) {
            this.name = name;
            this.rate = rate;
        }
    }
}
