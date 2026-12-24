package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.fiscal.FiscalLocalization;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.services.pricing.PricingDomainService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class PricingService implements IPricingService {

    private final FiscalLocalizationRegistry fiscalLocalizationRegistry;
    private final JpaCompanySettingsRepository companySettingsRepository;

    @Override
    public void initPricing(ProductJpa product, CreateProduitRequest request) {
        if (request.getPricingInfo() == null) {
            throw new IllegalArgumentException("Le bloc pricing est obligatoire");
        }

        BigDecimal prixAchat = Optional.ofNullable(request.getPricingInfo().getPrixAchat()).orElse(BigDecimal.ZERO);
        BigDecimal prixVente = request.getPricingInfo().getPrixVente();
        PricingDomainService.validateNonNegative(prixAchat, prixVente);

        String taxCode = request.getTaxCode();
        BigDecimal tauxTva;
        boolean tvaApplicable;

        if (taxCode != null && !taxCode.isBlank()) {
            TaxDefinition taxDef = resolveTaxDefinition(taxCode);
            tauxTva = taxDef.rate();
            tvaApplicable = taxDef.rate().compareTo(BigDecimal.ZERO) != 0;
            product.setTaxCode(taxDef.code());
            log.info("Product tax resolved: code={}, rate={}, name={}", taxDef.code(), taxDef.rate(), taxDef.name());
        } else {
            tvaApplicable = Boolean.TRUE.equals(request.getPricingInfo().getTvaApplicable());
            tauxTva = PricingDomainService.normalizeRate(request.getPricingInfo().getTauxTva(), tvaApplicable);
        }

        String devise = PricingDomainService.defaultDevise(
                PricingDomainService.normalizeDevise(request.getPricingInfo().getDevise())
        );

        product.setPrixAchat(prixAchat);
        product.setPrixVente(prixVente);
        product.setTauxTva(tauxTva);
        product.setDevise(devise);
    }

    @Override
    public void updatePricing(ProductJpa product, PricingInfoRequest request, String userId) {
        if (request == null || !hasAnyUpdatableField(request)) {
            throw new IllegalArgumentException("Au moins un champ pricing doit etre fourni");
        }

        BigDecimal prixAchat = Optional.ofNullable(request.getPrixAchat())
                .orElseGet(() -> product.getPrixAchat() != null ? product.getPrixAchat() : BigDecimal.ZERO);
        BigDecimal prixVente = request.getPrixVente() != null
                ? request.getPrixVente()
                : product.getPrixVente();
        PricingDomainService.validateNonNegative(prixAchat, prixVente);

        boolean tvaApplicable = Optional.ofNullable(request.getTvaApplicable())
                .orElseGet(() -> PricingDomainService.isTaxApplicable(product.getTauxTva()));
        BigDecimal tauxTva = PricingDomainService.normalizeRate(
                request.getTauxTva() != null ? request.getTauxTva() : product.getTauxTva(),
                tvaApplicable
        );

        String devise = Optional.ofNullable(PricingDomainService.normalizeDevise(request.getDevise()))
                .orElseGet(() -> product.getDevise() != null ? product.getDevise() : "TND");

        product.setPrixAchat(prixAchat);
        product.setPrixVente(prixVente);
        product.setTauxTva(tauxTva);
        product.setDevise(devise);
    }

    private TaxDefinition resolveTaxDefinition(String taxCode) {
        String fiscalCountry = resolveFiscalCountry();
        FiscalLocalization localization = fiscalLocalizationRegistry.resolve(fiscalCountry);
        TaxProfile activeProfile = localization.getActiveTaxProfile(LocalDate.now())
                .orElseGet(() -> localization.getLatestTaxProfile()
                        .orElseThrow(() -> new IllegalArgumentException(
                                "Aucun profil fiscal actif pour la juridiction " + fiscalCountry)));
        return activeProfile.findTaxByCode(taxCode)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Code fiscal inconnu '" + taxCode + "' pour la juridiction " + fiscalCountry
                        + ". Codes valides : " + activeProfile.taxes().stream()
                                .map(TaxDefinition::code)
                                .toList()));
    }

    private String resolveFiscalCountry() {
        return companySettingsRepository.findAll().stream()
                .findFirst()
                .map(CompanySettingsJpa::getFiscalCountry)
                .filter(fc -> fc != null && !fc.isBlank())
                .orElse("TN");
    }

    private boolean hasAnyUpdatableField(PricingInfoRequest request) {
        return request.getPrixAchat() != null
                || request.getPrixVente() != null
                || request.getTvaInclusePrixAchat() != null
                || request.getTvaApplicable() != null
                || request.getTauxTva() != null
                || PricingDomainService.normalizeDevise(request.getDevise()) != null;
    }
}
