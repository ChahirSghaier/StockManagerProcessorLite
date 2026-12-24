package ch.sghaier.mystocky.pricing.internal.persistence.jpa;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.fiscal.FiscalLocalization;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationException;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.pricing.api.PurchaseTaxResolutionPort;
import ch.sghaier.mystocky.pricing.domain.tax.AuthoritativePurchaseTaxResolver;
import ch.sghaier.mystocky.pricing.domain.tax.ResolvedPurchaseTax;
import ch.sghaier.mystocky.pricing.domain.tax.TaxResolutionException;
import ch.sghaier.mystocky.product.domain.ProductId;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

/** Loads authoritative fiscal context from the product and the single company configuration. */
@Repository
public class JpaPurchaseTaxResolutionAdapter implements PurchaseTaxResolutionPort {
    private final JpaProductRepository products;
    private final JpaCompanySettingsRepository companySettings;
    private final FiscalLocalizationRegistry localizations;
    private final AuthoritativePurchaseTaxResolver resolver = new AuthoritativePurchaseTaxResolver();

    public JpaPurchaseTaxResolutionAdapter(JpaProductRepository products,
                                           JpaCompanySettingsRepository companySettings,
                                           FiscalLocalizationRegistry localizations) {
        this.products = products;
        this.companySettings = companySettings;
        this.localizations = localizations;
    }

    @Override
    public ResolvedPurchaseTax resolvePurchaseTax(ProductId productId, LocalDate businessDate) {
        ProductJpa product = products.findById(productId.value())
                .orElseThrow(() -> new TaxResolutionException("Product not found: " + productId.value()));
        List<CompanySettingsJpa> settings = companySettings.findAll();
        if (settings.size() != 1) {
            throw new TaxResolutionException("Purchase tax requires exactly one company fiscal configuration; found "
                    + settings.size());
        }
        String fiscalCountry = settings.get(0).getFiscalCountry();
        if (fiscalCountry == null || fiscalCountry.isBlank()) {
            throw new TaxResolutionException("Company fiscal country is required for purchase tax resolution");
        }

        FiscalLocalization localization;
        try {
            localization = localizations.resolve(fiscalCountry);
        } catch (FiscalLocalizationException exception) {
            throw new TaxResolutionException(exception.getMessage());
        }
        return resolver.resolve(localization.taxProfiles(), product.getTaxCode(), businessDate);
    }
}
