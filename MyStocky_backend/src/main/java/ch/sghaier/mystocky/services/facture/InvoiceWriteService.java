package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.PaiementFacture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.entity.InvoicePaymentJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Slf4j
public class InvoiceWriteService {

    private final InvoiceMapper invoiceMapper;
    private final JpaInvoiceRepository invoiceRepository;
    private final JpaInvoiceLineRepository lineRepository;
    private final JpaInvoicePaymentRepository paymentRepository;
    private final JpaInvoiceReturnRepository returnRepository;
    private final CompanyConfigService companyConfigService;

    @Transactional
    public InvoiceJpa writeInvoice(Facture facture) {
        return writeInvoice(facture, null);
    }

    @Transactional
    public InvoiceJpa writeInvoice(Facture facture, String idempotencyKey) {
        if (facture == null) {
            log.warn("writeInvoice: skipped null facture");
            return null;
        }
        if (facture.getId() == null) {
            facture.setId(UUID.randomUUID().toString().toUpperCase());
        }

        String invoiceId = facture.getId();

        InvoiceJpa invoiceJpa = invoiceMapper.toInvoiceJpa(facture);
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            invoiceJpa.setIdempotencyKey(idempotencyKey);
        }
        String currencyCode = resolveCurrency(invoiceJpa.getCurrencyCode());
        invoiceJpa.setCurrencyCode(currencyCode);
        invoiceJpa = invoiceRepository.save(invoiceJpa);

        List<InvoiceLineJpa> lines = invoiceMapper.toLineJpas(
                invoiceJpa,
                facture.getLignes(),
                facture.isLegacyFinancialSnapshot()
        );
        lines.forEach(l -> { if (l.getCurrencyCode() == null) l.setCurrencyCode(currencyCode); });

        Map<Long, InvoiceLineJpa> existingLinesById = new HashMap<>();
        for (InvoiceLineJpa existing : lineRepository.findByInvoice_Id(invoiceId)) {
            if (existing.getId() != null) {
                existingLinesById.put(existing.getId(), existing);
            }
        }
        Set<Long> retainedIds = new HashSet<>();
        for (InvoiceLineJpa line : lines) {
            Long lineId = line.getId();
            if (lineId == null) {
                continue;
            }
            if (!retainedIds.add(lineId) || !existingLinesById.containsKey(lineId)) {
                throw new ConflictException("Identifiant de ligne invalide pour cette facture");
            }
            existingLinesById.remove(lineId);
        }
        if (!existingLinesById.isEmpty()) {
            lineRepository.deleteAll(existingLinesById.values());
        }
        lineRepository.saveAll(lines);

        paymentRepository.deleteByInvoice_Id(invoiceId);
        if (facture.getHistoriquePaiements() != null && !facture.getHistoriquePaiements().isEmpty()) {
            List<InvoicePaymentJpa> payments = invoiceMapper.toPaymentJpas(invoiceJpa, facture.getHistoriquePaiements());
            payments.forEach(p -> { if (p.getCurrencyCode() == null) p.setCurrencyCode(currencyCode); });
            paymentRepository.saveAll(payments);
        }

        writeReturns(invoiceJpa, facture.getHistoriqueRetours(), currencyCode);

        log.debug("Wrote InvoiceJpa {} with lines/payments/returns", invoiceId);
        return invoiceJpa;
    }

    private void writeReturns(InvoiceJpa invoice, List<RetourFacture> domainReturns, String currencyCode) {
        List<InvoiceReturnJpa> existingRows = returnRepository.findByInvoice_Id(invoice.getId());
        Map<String, InvoiceReturnJpa> existingByReturnId = new HashMap<>();
        for (InvoiceReturnJpa existing : existingRows) {
            if (existing.getReturnId() != null) {
                existingByReturnId.put(existing.getReturnId(), existing);
            }
        }

        List<InvoiceReturnJpa> mappedReturns = invoiceMapper.toReturnJpas(invoice, domainReturns);
        for (InvoiceReturnJpa mapped : mappedReturns) {
            InvoiceReturnJpa existing = existingByReturnId.remove(mapped.getReturnId());
            if (existing != null) {
                mapped.setId(existing.getId());
            }
            if (mapped.getCurrencyCode() == null) {
                mapped.setCurrencyCode(currencyCode);
            }
        }
        if (!mappedReturns.isEmpty()) {
            returnRepository.saveAll(mappedReturns);
        }
        if (!existingByReturnId.isEmpty()) {
            returnRepository.deleteAll(existingByReturnId.values());
        }
    }

    @Transactional
    public void addPayment(String invoiceId, PaiementFacture paiement) {
        if (paiement == null) return;
        InvoiceJpa invoice = invoiceRepository.findById(invoiceId).orElse(null);
        if (invoice == null) return;
        List<InvoicePaymentJpa> payments = invoiceMapper.toPaymentJpas(invoice, java.util.List.of(paiement));
        payments.forEach(p -> { if (p.getCurrencyCode() == null) p.setCurrencyCode(invoice.getCurrencyCode()); });
        paymentRepository.saveAll(payments);
    }

    @Transactional
    public void addReturn(String invoiceId, RetourFacture retour) {
        if (retour == null) return;
        InvoiceJpa invoice = invoiceRepository.findById(invoiceId).orElse(null);
        if (invoice == null) return;
        List<InvoiceReturnJpa> returns = invoiceMapper.toReturnJpas(invoice, java.util.List.of(retour));
        returns.forEach(r -> { if (r.getCurrencyCode() == null) r.setCurrencyCode(invoice.getCurrencyCode()); });
        returnRepository.saveAll(returns);
    }

    @Transactional
    public void deleteInvoice(String invoiceId) {
        if (invoiceId == null) return;
        lineRepository.deleteByInvoice_Id(invoiceId);
        paymentRepository.deleteByInvoice_Id(invoiceId);
        returnRepository.deleteByInvoice_Id(invoiceId);
        invoiceRepository.deleteById(invoiceId);
        log.debug("Deleted InvoiceJpa {} with children", invoiceId);
    }

    private String resolveCurrency(String currency) {
        return (currency != null && !currency.isBlank()) ? currency : companyConfigService.getCurrency();
    }
}
