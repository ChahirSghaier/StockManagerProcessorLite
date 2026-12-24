package ch.sghaier.mystocky.services.pricing;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Service
public class VatService {

    private static final int SCALE = 2;

    public BigDecimal toHT(BigDecimal ttc, BigDecimal rate) {
        if (ttc == null || rate == null) return BigDecimal.ZERO;
        BigDecimal divisor = BigDecimal.ONE.add(rate);
        return ttc.divide(divisor, SCALE, RoundingMode.HALF_UP);
    }

    public BigDecimal toTTC(BigDecimal ht, BigDecimal rate) {
        if (ht == null || rate == null) return BigDecimal.ZERO;
        return ht.multiply(BigDecimal.ONE.add(rate))
                .setScale(SCALE, RoundingMode.HALF_UP);
    }

    public BigDecimal getVAT(BigDecimal ttc, BigDecimal rate) {
        if (ttc == null || rate == null) return BigDecimal.ZERO;
        BigDecimal ht = toHT(ttc, rate);
        return ttc.subtract(ht).setScale(SCALE, RoundingMode.HALF_UP);
    }

    public BigDecimal computeMargin(BigDecimal saleTTC, BigDecimal purchaseTTC, BigDecimal rate) {
        if (saleTTC == null || purchaseTTC == null || rate == null) return BigDecimal.ZERO;
        BigDecimal saleHT = toHT(saleTTC, rate);
        BigDecimal purchaseHT = toHT(purchaseTTC, rate);
        return saleHT.subtract(purchaseHT).setScale(SCALE, RoundingMode.HALF_UP);
    }
}
