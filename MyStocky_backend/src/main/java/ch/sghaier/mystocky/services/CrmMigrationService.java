package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CrmMigrationService {

    private static final Logger log = LoggerFactory.getLogger(CrmMigrationService.class);

    private final JpaInvoiceRepository invoiceRepo;
    private final JpaCustomerRepository customerRepo;

    @Transactional
    public void migrateExistingInvoices() {
        List<InvoiceJpa> unlinked = invoiceRepo.findUnlinkedInvoices();
        if (unlinked.isEmpty()) {
            log.info("No unlinked invoices to migrate");
            return;
        }

        List<CustomerJpa> allCustomers = customerRepo.findByActiveTrueOrderByFullNameAsc();
        Map<String, Long> nameToId = buildNameToIdMap(allCustomers);

        int matched = 0;
        int skipped = 0;

        for (InvoiceJpa invoice : unlinked) {
            String name = invoice.getAcheteurId();
            if (name == null || name.isBlank()) {
                skipped++;
                continue;
            }
            Long customerId = nameToId.get(name.trim().toLowerCase());
            if (customerId != null) {
                invoice.setCustomerLongId(customerId);
                invoiceRepo.save(invoice);
                matched++;
            } else {
                skipped++;
            }
        }

        log.info("CRM migration: {} invoices linked, {} skipped (no matching customer)", matched, skipped);
    }

    private Map<String, Long> buildNameToIdMap(List<CustomerJpa> customers) {
        Map<String, Long> unique = new HashMap<>();
        Map<String, Integer> frequency = new HashMap<>();
        for (CustomerJpa c : customers) {
            String key = c.getFullName().toLowerCase();
            frequency.merge(key, 1, Integer::sum);
        }
        for (CustomerJpa c : customers) {
            String key = c.getFullName().toLowerCase();
            if (frequency.get(key) == 1) {
                unique.put(key, c.getId());
            }
        }
        frequency.entrySet().stream()
                .filter(e -> e.getValue() > 1)
                .forEach(e -> log.warn("Duplicate customer name '{}' ({} occurrences) â€” skipping auto-link", e.getKey(), e.getValue()));
        return unique;
    }
}
