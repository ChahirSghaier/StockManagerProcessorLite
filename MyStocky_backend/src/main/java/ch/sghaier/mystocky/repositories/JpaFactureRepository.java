package ch.sghaier.mystocky.repositories;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import ch.sghaier.mystocky.services.facture.InvoiceWriteService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * JPA-backed implementation of FactureRepository.
 * Adapts InvoiceJpa persistence to the legacy Facture domain model.
 * Bridges old service code to new JPA infrastructure without breaking existing API.
 */
@Repository
@RequiredArgsConstructor
@Slf4j
public class JpaFactureRepository implements FactureRepository {

    private final JpaInvoiceRepository jpaInvoiceRepository;
    private final JpaInvoiceLineRepository lineRepository;
    private final JpaInvoicePaymentRepository paymentRepository;
    private final JpaInvoiceReturnRepository returnRepository;
    private final InvoiceMapper invoiceMapper;
    private final InvoiceWriteService invoiceWriteService;
    private final InvoiceFinancialCorrectionPort financialCorrections;

    @Override
    public Optional<Facture> findById(String id) {
        if (id == null) {
            return Optional.empty();
        }
        return jpaInvoiceRepository.findById(id)
                .map(this::fromInvoiceJpa);
    }

    @Override
    public Optional<Facture> findByNumeroFactureIgnoreCase(String numeroFacture) {
        if (numeroFacture == null) {
            return Optional.empty();
        }
        return jpaInvoiceRepository.findByNumeroFactureIgnoreCase(numeroFacture)
                .map(this::fromInvoiceJpa);
    }

    @Override
    public Facture save(Facture facture) {
        if (facture == null) {
            return null;
        }
        // Use InvoiceWriteService for complex save with related entities (lignes, paiements, retours)
        InvoiceJpa saved = invoiceWriteService.writeInvoice(facture);
        return fromInvoiceJpa(saved);
    }

    @Override
    public void delete(Facture facture) {
        if (facture == null) {
            return;
        }
        // Use InvoiceWriteService to ensure cascade delete (lignes, paiements, retours)
        invoiceWriteService.deleteInvoice(facture.getId());
    }

    /**
     * Converts InvoiceJpa to legacy Facture domain model.
     * Uses InvoiceMapper to perform proper mapping including related entities.
     */
    private Facture fromInvoiceJpa(InvoiceJpa jpa) {
        if (jpa == null) {
            return null;
        }
        // Fetch related entities for complete mapping
        var lines = lineRepository.findByInvoice_Id(jpa.getId());
        var payments = paymentRepository.findByInvoice_Id(jpa.getId());
        var returns = returnRepository.findByInvoice_Id(jpa.getId());
        
        // Use InvoiceMapper to convert to Facture domain model
        Facture facture = invoiceMapper.toFacture(jpa, lines, payments, returns);
        financialCorrections.findLatestByInvoiceId(jpa.getId())
                .ifPresent(correction -> facture.appliquerMontantNetCorrige(correction.amountAfter()));
        log.debug("Converted InvoiceJpa {} to Facture domain model", jpa.getId());
        return facture;
    }
}
