package ch.sghaier.mystocky.export.providers;

import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.export.dto.ExportType;
import ch.sghaier.mystocky.export.dto.FactureSearchCriteria;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Component
@RequiredArgsConstructor
public class FactureExportProvider implements ExportDataProvider {

    private static final int MAX_EXPORT_ROWS = 5000;

    private final JpaInvoiceRepository jpaInvoiceRepository;
    private final JpaInvoiceLineRepository jpaInvoiceLineRepository;
    private final JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    private final JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    private final InvoiceMapper invoiceMapper;

    @Override
    public ExportType supports() {
        return ExportType.FACTURE;
    }

    @Override
    public ExportContext loadData(Object criteria) {
        FactureSearchCriteria casted = criteria instanceof FactureSearchCriteria
                ? (FactureSearchCriteria) criteria
                : new FactureSearchCriteria();

        List<Facture> factures = resolveFactures(casted);

        return ExportContext.builder()
                .titre("Export Factures Vente")
                .factures(factures)
                .applicationName("myStocky")
                .generatedAt(LocalDateTime.now())
                .build();
    }

    private List<Facture> resolveFactures(FactureSearchCriteria criteria) {
        LocalDate startDate = criteria.getDateDebut();
        LocalDate endDate = criteria.getDateFin();
        String statut = criteria.getStatut() != null ? criteria.getStatut().name() : null;

        List<InvoiceJpa> jpaInvoices;

        if (statut != null && startDate != null && endDate != null) {
            validateDateRange(startDate, endDate);
            jpaInvoices = jpaInvoiceRepository.findByTypeAndStatutAndDatePaiementBetween(
                    TypeFacture.VENTE.name(),
                    statut,
                    startDate.atStartOfDay(),
                    endDate.plusDays(1).atStartOfDay().minusNanos(1),
                    PageRequest.of(0, MAX_EXPORT_ROWS)
            );
        } else if (startDate != null || endDate != null) {
            LocalDate safeStartDate = startDate != null ? startDate : LocalDate.now().minusMonths(1);
            LocalDate safeEndDate = endDate != null ? endDate : LocalDate.now();
            validateDateRange(safeStartDate, safeEndDate);
            jpaInvoices = jpaInvoiceRepository.findByTypeAndDateCreationBetween(
                    TypeFacture.VENTE.name(),
                    safeStartDate.atStartOfDay(),
                    safeEndDate.plusDays(1).atStartOfDay().minusNanos(1),
                    PageRequest.of(0, MAX_EXPORT_ROWS, Sort.by(Sort.Direction.DESC, "dateCreation"))
            );
        } else if (statut != null) {
            jpaInvoices = jpaInvoiceRepository.findByTypeAndStatut(
                    TypeFacture.VENTE.name(),
                    statut,
                    PageRequest.of(0, MAX_EXPORT_ROWS, Sort.by(Sort.Direction.DESC, "dateCreation"))
            ).getContent();
        } else {
            jpaInvoices = jpaInvoiceRepository.findByType(
                    TypeFacture.VENTE.name(),
                    PageRequest.of(0, MAX_EXPORT_ROWS, Sort.by(Sort.Direction.DESC, "dateCreation"))
            ).getContent();
        }

        return jpaInvoices.stream().map(this::toFacture).toList();
    }

    private Facture toFacture(InvoiceJpa inv) {
        if (inv == null) return null;
        var lines = jpaInvoiceLineRepository.findByInvoice_Id(inv.getId());
        var payments = jpaInvoicePaymentRepository.findByInvoice_Id(inv.getId());
        var returns = jpaInvoiceReturnRepository.findByInvoice_Id(inv.getId());
        return invoiceMapper.toFacture(inv, lines, payments, returns);
    }

    private void validateDateRange(LocalDate startDate, LocalDate endDate) {
        if (startDate != null && endDate != null && endDate.isBefore(startDate)) {
            throw new IllegalArgumentException("dateFin doit etre superieure ou egale a dateDebut");
        }
    }
}
