package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.config.ComputedSegment;
import ch.sghaier.mystocky.dto.config.CustomerInsights;
import ch.sghaier.mystocky.dto.config.CustomerInsights.TopProduct;
import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class CustomerInsightsService {

    private final JpaCustomerRepository customerRepo;
    private final JpaInvoiceRepository invoiceRepo;
    private final JpaInvoiceLineRepository lineRepo;
    private final CustomerSegmentService segmentService;
    private final CompanyConfigService companyConfigService;

    public CustomerInsights getInsights(Long customerId) {
        return getInsights(customerId, null);
    }

    public CustomerInsights getInsights(Long customerId, LocalDate asOf) {
        CustomerJpa customer = customerRepo.findById(customerId)
                .orElseThrow(() -> new RuntimeException("Customer not found: " + customerId));

        List<InvoiceJpa> invoices;
        if (asOf != null) {
            LocalDateTime cutoff = asOf.atTime(LocalTime.MAX);
            invoices = invoiceRepo.findByCustomerLongIdAndDateEmissionBeforeOrderByDateEmissionDesc(
                    customer.getId(), cutoff);
        } else {
            invoices = invoiceRepo.findByCustomerLongIdOrderByDateEmissionDesc(customer.getId());
        }
        List<InvoiceJpa> validInvoices = invoices.stream()
                .filter(i -> !"ANNULEE".equals(i.getStatut()))
                .toList();

        int totalInvoices = validInvoices.size();
        double totalRevenue = validInvoices.stream().mapToDouble(InvoiceJpa::getMontantTtc).sum();
        double averageBasket = totalInvoices > 0 ? Math.round((totalRevenue / totalInvoices) * 100.0) / 100.0 : 0;

        LocalDateTime firstPurchase = validInvoices.stream()
                .map(InvoiceJpa::getDateEmission)
                .filter(d -> d != null)
                .min(LocalDateTime::compareTo)
                .orElse(null);

        LocalDateTime lastPurchase = validInvoices.stream()
                .map(InvoiceJpa::getDateEmission)
                .filter(d -> d != null)
                .max(LocalDateTime::compareTo)
                .orElse(null);

        double frequency = 0;
        if (firstPurchase != null && lastPurchase != null && totalInvoices > 1) {
            long days = ChronoUnit.DAYS.between(firstPurchase, lastPurchase);
            long months = Math.max(days / 30, 1);
            frequency = Math.round(((double) totalInvoices / months) * 100.0) / 100.0;
        }

        List<TopProduct> topProducts = computeTopProducts(validInvoices);

        double avgBasketAll = invoiceRepo.averageBasketAll();
        ComputedSegment computedSegment = segmentService.compute(
                totalInvoices, totalRevenue, averageBasket, avgBasketAll,
                firstPurchase, lastPurchase, frequency);

        CustomerInsights insights = new CustomerInsights(
                customer.getId(), customer.getFullName(),
                customer.getSegment(), customer.getLoyaltyLevel(),
                totalInvoices, Math.round(totalRevenue * 100.0) / 100.0, averageBasket,
                firstPurchase, lastPurchase, frequency, topProducts,
                computedSegment);
        insights.setCurrencyCode(companyConfigService.getCurrency());
        return insights;
    }

    private List<TopProduct> computeTopProducts(List<InvoiceJpa> invoices) {
        List<String> invoiceIds = invoices.stream().map(InvoiceJpa::getId).toList();
        if (invoiceIds.isEmpty()) return List.of();

        List<InvoiceLineJpa> lines = lineRepo.findByInvoice_IdIn(invoiceIds);
        Map<String, List<InvoiceLineJpa>> grouped = lines.stream()
                .filter(l -> l.getNomProduit() != null && !l.getNomProduit().isBlank())
                .collect(Collectors.groupingBy(InvoiceLineJpa::getNomProduit));

        return grouped.entrySet().stream()
                .map(entry -> {
                    long count = entry.getValue().size();
                    double total = entry.getValue().stream().mapToDouble(InvoiceLineJpa::getSousTotal).sum();
                    return new TopProduct(entry.getKey(), count, Math.round(total * 100.0) / 100.0);
                })
                .sorted(Comparator.comparingLong(TopProduct::getCount).reversed())
                .limit(5)
                .toList();
    }
}
