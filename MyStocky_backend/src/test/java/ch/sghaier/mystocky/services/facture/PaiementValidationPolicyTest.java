package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PaiementValidationPolicyTest {

    private final PaiementValidationPolicy policy = new PaiementValidationPolicy();

    @Test
    void validateShouldRejectMissingReferenceForChequeOrVirement() {
        Facture facture = Facture.builder().dateEmission(LocalDate.of(2026, 2, 1)).build();
        PaiementFactureRequest request = new PaiementFactureRequest(
                ModePaiement.CHEQUE,
                new BigDecimal("10.000"),
                " ",
                LocalDate.of(2026, 2, 5)
        );

        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> policy.validateForInvoice(facture, request)
        );

        assertEquals("Reference obligatoire pour mode paiement CHEQUE/VIREMENT", ex.getMessage());
    }

    @Test
    void validateShouldAcceptEspecesWithoutReference() {
        Facture facture = Facture.builder().dateEmission(LocalDate.of(2026, 2, 1)).build();
        PaiementFactureRequest request = new PaiementFactureRequest(
                ModePaiement.ESPECES,
                new BigDecimal("10.000"),
                null,
                LocalDate.of(2026, 2, 5)
        );

        assertDoesNotThrow(() -> policy.validateForInvoice(facture, request));
    }
    @Test
    void validateShouldAcceptCarteAndTicketRestaurantWithoutReference() {
        Facture facture = Facture.builder().dateEmission(LocalDate.of(2026, 2, 1)).build();

        PaiementFactureRequest carteRequest = new PaiementFactureRequest(
                ModePaiement.CARTE_BANCAIRE,
                new BigDecimal("15.000"),
                null,
                LocalDate.of(2026, 2, 6)
        );

        PaiementFactureRequest mobileRequest = new PaiementFactureRequest(
                ModePaiement.TICKET_RESTAURANT,
                new BigDecimal("12.500"),
                null,
                LocalDate.of(2026, 2, 6)
        );

        assertDoesNotThrow(() -> policy.validateForInvoice(facture, carteRequest));
        assertDoesNotThrow(() -> policy.validateForInvoice(facture, mobileRequest));
    }
    @Test
    void validateShouldRejectDateEcheanceBeforeDateEmission() {
        Facture facture = Facture.builder().dateEmission(LocalDate.of(2026, 2, 10)).build();
        PaiementFactureRequest request = new PaiementFactureRequest(
                ModePaiement.VIREMENT,
                new BigDecimal("10.000"),
                "TR-01",
                LocalDate.of(2026, 2, 9)
        );

        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> policy.validateForInvoice(facture, request)
        );

        assertEquals("Date echeance invalide: elle doit etre >= date emission", ex.getMessage());
    }
}

