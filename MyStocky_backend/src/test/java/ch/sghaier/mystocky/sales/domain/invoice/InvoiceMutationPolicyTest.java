package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class InvoiceMutationPolicyTest {
    @Test
    void purchaseDraftRequiresSupplierId() {
        Facture draft = new Facture();
        draft.setType(TypeFacture.ACHAT);

        assertThrows(IllegalArgumentException.class, () -> InvoiceMutationPolicy.validateDraft(draft));
    }

    @Test
    void purchaseDraftWithSupplierIdPassesSupplierValidation() {
        Facture draft = new Facture();
        draft.setType(TypeFacture.ACHAT);
        draft.setFournisseurId("supplier-1");

        assertDoesNotThrow(() -> InvoiceMutationPolicy.validateDraft(draft));
    }
}
