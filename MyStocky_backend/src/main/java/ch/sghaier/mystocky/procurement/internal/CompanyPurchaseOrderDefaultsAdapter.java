package ch.sghaier.mystocky.procurement.internal;

import ch.sghaier.mystocky.procurement.api.PurchaseOrderDefaultsPort;
import ch.sghaier.mystocky.services.CompanyConfigService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class CompanyPurchaseOrderDefaultsAdapter implements PurchaseOrderDefaultsPort {
    private final CompanyConfigService companyConfigService;

    @Override
    public String companyCurrency() {
        return companyConfigService.getCurrency();
    }
}
