package ch.sghaier.mystocky.dto.charts;

public record ChartTemporalSummary(
        int salesInvoices,
        int purchaseInvoices,
        int paidInvoices,
        int pendingInvoices,
        int withDocumentInvoices,
        int totalInvoices,
        int missingDocumentInvoices
) {
}
