package ch.sghaier.mystocky.export.providers;

import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.export.dto.ExportType;
import ch.sghaier.mystocky.export.dto.FactureReceiptCriteria;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Component
@RequiredArgsConstructor
public class FactureReceiptExportProvider implements ExportDataProvider {

    private final JpaInvoiceRepository jpaInvoiceRepository;
    private final JpaInvoiceLineRepository jpaInvoiceLineRepository;
    private final JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    private final JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    private final InvoiceMapper invoiceMapper;

    @Override
    public ExportType supports() {
        return ExportType.FACTURE_RECEIPT;
    }

    @Override
    public ExportContext loadData(Object criteria) {
        if (!(criteria instanceof FactureReceiptCriteria casted)) {
            throw new IllegalArgumentException("Critere recu facture invalide");
        }

        String factureId = casted.getFactureId();
        if (factureId == null || factureId.isBlank()) {
            throw new IllegalArgumentException("factureId est obligatoire pour generer un recu");
        }

        var invoiceJpa = jpaInvoiceRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));

        Facture facture = toFacture(invoiceJpa);

        if (!TypeFacture.VENTE.equals(facture.getType())) {
            throw new ConflictException(
                    "Le recu de vente final est disponible uniquement pour une facture VENTE payee"
            );
        }

        if (!isReceiptEligible(facture)) {
            throw new ConflictException(
                    "Le recu de vente final est disponible uniquement pour une facture PAYEE"
            );
        }

        return ExportContext.builder()
                .titre("Facture")
                .receiptFacture(facture)
                .includeQr(Boolean.TRUE.equals(casted.getIncludeQr()))
                .receiptNotes(casted.getNotes())
                .receiptLanguage(casted.getLanguage())
                .applicationName("myStocky")
                .generatedAt(LocalDateTime.now())
                .build();
    }

    private Facture toFacture(ch.sghaier.mystocky.domain.entity.InvoiceJpa inv) {
        if (inv == null) return null;
        var lines = jpaInvoiceLineRepository.findByInvoice_Id(inv.getId());
        var payments = jpaInvoicePaymentRepository.findByInvoice_Id(inv.getId());
        var returns = jpaInvoiceReturnRepository.findByInvoice_Id(inv.getId());
        return invoiceMapper.toFacture(inv, lines, payments, returns);
    }

    private boolean isReceiptEligible(Facture facture) {
        if (facture == null || facture.getStatut() == null) {
            return false;
        }

        FactureStatus statut = facture.getStatut();
        return FactureStatus.PAYEE.equals(statut);
    }
}
