package ch.sghaier.mystocky.entities.facture;

import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;

import java.util.Objects;

/** Exact Money v2 cost snapshot captured on an invoice line. */
public record ExactInvoiceCostSnapshot(
        Money unitCost,
        Money totalCost,
        String scalePolicyVersion
) {
    public ExactInvoiceCostSnapshot {
        Objects.requireNonNull(unitCost, "unitCost is required");
        Objects.requireNonNull(totalCost, "totalCost is required");
        Objects.requireNonNull(scalePolicyVersion, "scalePolicyVersion is required");
        if (scalePolicyVersion.isBlank()) {
            throw new IllegalArgumentException("Money scale policy version is required");
        }
        if (!unitCost.currency().equals(totalCost.currency())
                || unitCost.priceBasis() != PriceBasis.HT
                || totalCost.priceBasis() != PriceBasis.HT) {
            throw new IllegalArgumentException("Invoice cost snapshots must share a currency and use HT basis");
        }
        if (unitCost.amount().signum() < 0 || totalCost.amount().signum() < 0) {
            throw new IllegalArgumentException("Invoice cost snapshots cannot be negative");
        }
    }

    public ExactInvoiceCostSnapshot withTotalCost(Money newTotalCost) {
        return new ExactInvoiceCostSnapshot(unitCost, newTotalCost, scalePolicyVersion);
    }
}
