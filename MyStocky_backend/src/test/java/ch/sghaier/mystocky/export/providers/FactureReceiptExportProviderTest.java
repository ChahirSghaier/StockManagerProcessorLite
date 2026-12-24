package ch.sghaier.mystocky.export.providers;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.export.dto.FactureReceiptCriteria;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FactureReceiptExportProviderTest {

    @Mock private JpaInvoiceRepository invoiceRepository;
    @Mock private JpaInvoiceLineRepository lineRepository;
    @Mock private JpaInvoicePaymentRepository paymentRepository;
    @Mock private JpaInvoiceReturnRepository returnRepository;
    @Mock private InvoiceMapper invoiceMapper;

    @InjectMocks private FactureReceiptExportProvider provider;

    @Test
    void allowsPaidSalesAndPreservesReceiptOptions() {
        Facture facture = facture(TypeFacture.VENTE, FactureStatus.PAYEE);
        arrangeInvoice(facture);

        ExportContext context = provider.loadData(FactureReceiptCriteria.builder()
                .factureId("invoice-1")
                .includeQr(true)
                .notes("Merci")
                .language(ReceiptLanguage.AR)
                .build());

        assertEquals(facture, context.getReceiptFacture());
        assertTrue(context.getIncludeQr());
        assertEquals("Merci", context.getReceiptNotes());
        assertEquals(ReceiptLanguage.AR, context.getReceiptLanguage());
    }

    @Test
    void rejectsValidatedAndPartiallyPaidSales() {
        for (FactureStatus status : List.of(FactureStatus.VALIDEE, FactureStatus.PARTIELLEMENT_PAYEE)) {
            arrangeInvoice(facture(TypeFacture.VENTE, status));

            ConflictException exception = assertThrows(ConflictException.class,
                    () -> provider.loadData(FactureReceiptCriteria.builder().factureId("invoice-1").build()));

            assertTrue(exception.getMessage().contains("PAYEE"));
        }
    }

    @Test
    void rejectsPaidPurchaseInvoices() {
        arrangeInvoice(facture(TypeFacture.ACHAT, FactureStatus.PAYEE));

        ConflictException exception = assertThrows(ConflictException.class,
                () -> provider.loadData(FactureReceiptCriteria.builder().factureId("invoice-1").build()));

        assertTrue(exception.getMessage().contains("VENTE payee"));
    }

    private void arrangeInvoice(Facture facture) {
        InvoiceJpa invoice = new InvoiceJpa();
        invoice.setId("invoice-1");
        when(invoiceRepository.findById("invoice-1")).thenReturn(Optional.of(invoice));
        when(lineRepository.findByInvoice_Id("invoice-1")).thenReturn(List.of());
        when(paymentRepository.findByInvoice_Id("invoice-1")).thenReturn(List.of());
        when(returnRepository.findByInvoice_Id("invoice-1")).thenReturn(List.of());
        when(invoiceMapper.toFacture(eq(invoice), anyList(), anyList(), anyList())).thenReturn(facture);
    }

    private Facture facture(TypeFacture type, FactureStatus status) {
        return Facture.builder().id("invoice-1").type(type).statut(status).build();
    }
}
