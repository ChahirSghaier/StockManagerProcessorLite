package ch.sghaier.mystocky.services.pricing;

import java.math.BigDecimal;
import java.math.RoundingMode;

public class PricingDomainService {

    private static final String DEFAULT_CURRENCY = "TND";
    private static final int SCALE = 2;

    public static final class PriceCalculation {
        public final BigDecimal prixAchat;
        public final BigDecimal prixAchatHt;
        public final BigDecimal prixVente;
        public final BigDecimal prixVenteTaxe;
        public final BigDecimal marge;
        public final Double margePercentage;
        public final boolean tvaInclusePrixAchat;
        public final boolean tvaApplicable;
        public final BigDecimal tauxTva;
        public final String devise;

        public PriceCalculation(BigDecimal prixAchat, BigDecimal prixAchatHt, BigDecimal prixVente,
                                BigDecimal prixVenteTaxe, BigDecimal marge, Double margePercentage,
                                boolean tvaInclusePrixAchat, boolean tvaApplicable,
                                BigDecimal tauxTva, String devise) {
            this.prixAchat = prixAchat;
            this.prixAchatHt = prixAchatHt;
            this.prixVente = prixVente;
            this.prixVenteTaxe = prixVenteTaxe;
            this.marge = marge;
            this.margePercentage = margePercentage;
            this.tvaInclusePrixAchat = tvaInclusePrixAchat;
            this.tvaApplicable = tvaApplicable;
            this.tauxTva = tauxTva;
            this.devise = devise;
        }
    }

    public static void validateNonNegative(BigDecimal prixAchat, BigDecimal prixVente) {
        if (prixAchat != null && prixAchat.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Le prix d'achat ne peut pas etre negatif");
        }
        if (prixVente != null && prixVente.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Le prix de vente ne peut pas etre negatif");
        }
    }

    public static BigDecimal normalizeRate(BigDecimal rate, boolean tvaApplicable) {
        if (!tvaApplicable) return BigDecimal.ZERO;
        if (rate == null) return null;
        if (rate.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Le taux TVA ne peut pas etre negatif");
        }
        if (rate.compareTo(BigDecimal.ONE) > 0) {
            return rate.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP);
        }
        return rate;
    }

    public static String normalizeDevise(String devise) {
        if (devise == null) return null;
        String trimmed = devise.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public static String defaultDevise(String devise) {
        return devise != null ? devise : DEFAULT_CURRENCY;
    }

    public static PriceCalculation compute(
            BigDecimal prixAchat, BigDecimal prixVente, String devise,
            boolean tvaInclusePrixAchat, boolean tvaApplicable, BigDecimal tauxTva
    ) {
        validateNonNegative(prixAchat, prixVente);

        BigDecimal safePrixAchat = prixAchat != null ? prixAchat : BigDecimal.ZERO;
        BigDecimal safePrixVente = prixVente != null ? prixVente : BigDecimal.ZERO;
        BigDecimal safeRate = normalizeRate(tauxTva, tvaApplicable);
        BigDecimal vatMultiplier = BigDecimal.ONE.add(safeRate);

        BigDecimal prixAchatHt = tvaInclusePrixAchat && tvaApplicable
                ? safePrixAchat.divide(vatMultiplier, 6, RoundingMode.HALF_UP)
                : safePrixAchat;
        BigDecimal marge = prixVente != null
                ? safePrixVente.subtract(prixAchatHt).setScale(3, RoundingMode.HALF_UP)
                : null;
        BigDecimal prixVenteTaxe = prixVente == null
                ? null
                : tvaApplicable
                        ? safePrixVente.multiply(vatMultiplier).setScale(3, RoundingMode.HALF_UP)
                        : safePrixVente.setScale(3, RoundingMode.HALF_UP);

        Double margePercentage = null;
        if (prixVente != null && prixAchatHt.compareTo(BigDecimal.ZERO) > 0) {
            margePercentage = safePrixVente
                    .subtract(prixAchatHt)
                    .divide(prixAchatHt, 6, RoundingMode.HALF_UP)
                    .multiply(new BigDecimal("100"))
                    .setScale(2, RoundingMode.HALF_UP)
                    .doubleValue();
        }

        return new PriceCalculation(
                safePrixAchat,
                prixAchatHt.setScale(3, RoundingMode.HALF_UP),
                prixVente,
                prixVenteTaxe,
                marge,
                margePercentage,
                tvaInclusePrixAchat,
                tvaApplicable,
                safeRate,
                defaultDevise(devise)
        );
    }

    public static BigDecimal toTTC(BigDecimal ht, BigDecimal rate) {
        if (ht == null || rate == null) return BigDecimal.ZERO;
        return ht.multiply(BigDecimal.ONE.add(rate)).setScale(SCALE, RoundingMode.HALF_UP);
    }

    public static BigDecimal toHT(BigDecimal ttc, BigDecimal rate) {
        if (ttc == null || rate == null) return BigDecimal.ZERO;
        return ttc.divide(BigDecimal.ONE.add(rate), SCALE, RoundingMode.HALF_UP);
    }

    public static boolean isTaxApplicable(BigDecimal tauxTva) {
        return tauxTva != null && tauxTva.compareTo(BigDecimal.ZERO) > 0;
    }

    /**
     * Calcule le profit HT historique d'une ligne ou d'un ensemble de lignes de vente.
     * R2.2-F: Retourne strictement null si le coutTotalHT est absent (ancienne facture sans snapshot).
     * Le profit nul (0.000) est une valeur financière valide (vente au prix coûtant).
     */
    public static BigDecimal computeHistoricalProfitHT(BigDecimal netHT, BigDecimal coutTotalHT) {
        if (coutTotalHT == null || netHT == null) {
            return null;
        }
        return netHT.subtract(coutTotalHT).setScale(3, RoundingMode.HALF_UP);
    }

    /**
     * Calcule le taux de marge HT historique en pourcentage (%).
     * R2.2-F: Retourne null si le profitHT est null ou si le revenu netHT <= 0.
     * Une marge à 0% est valide lorsque le profit est à 0.
     * Une marge négative est valide en cas de vente à perte (profit < 0).
     */
    public static Double computeHistoricalMarginPct(BigDecimal profitHT, BigDecimal netHT) {
        if (profitHT == null || netHT == null || netHT.compareTo(BigDecimal.ZERO) <= 0) {
            return null;
        }
        return profitHT.divide(netHT, 6, RoundingMode.HALF_UP)
                .multiply(new BigDecimal("100"))
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();
    }
}
