package ch.sghaier.mystocky.pricing.api;

import ch.sghaier.mystocky.pricing.domain.tax.ResolvedPurchaseTax;
import ch.sghaier.mystocky.product.domain.ProductId;

import java.time.LocalDate;

/** Resolves the product's purchase tax from the configured fiscal authority. */
public interface PurchaseTaxResolutionPort {
    ResolvedPurchaseTax resolvePurchaseTax(ProductId productId, LocalDate businessDate);
}
