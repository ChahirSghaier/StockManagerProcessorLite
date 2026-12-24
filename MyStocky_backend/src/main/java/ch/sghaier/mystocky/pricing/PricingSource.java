package ch.sghaier.mystocky.pricing;

public enum PricingSource {
    PRODUCT_BASE,
    SERVICE_CATALOG,
    INVOICE_OVERRIDE,
    DISCOUNT_RULE,
    DISCOUNT_LINE,
    MIXED_COMPOSITION,
    FALLBACK
}
