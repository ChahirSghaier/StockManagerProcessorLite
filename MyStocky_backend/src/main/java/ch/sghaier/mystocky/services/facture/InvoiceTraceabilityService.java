package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.LigneFacture;
import org.springframework.stereotype.Service;

@Service
public class InvoiceTraceabilityService {

    public String resolveSourcePurchaseInvoiceId(LigneFacture line) {
        if (line == null || line.getSourcePurchaseInvoiceId() == null) {
            return "";
        }

        String trimmed = line.getSourcePurchaseInvoiceId().trim();
        return trimmed.isEmpty() ? "" : trimmed;
    }
}
