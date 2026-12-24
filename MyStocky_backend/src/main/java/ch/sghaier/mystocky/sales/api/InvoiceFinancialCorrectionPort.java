package ch.sghaier.mystocky.sales.api;

import java.util.List;
import java.util.Optional;

public interface InvoiceFinancialCorrectionPort {
    List<InvoiceFinancialCorrection> findByInvoiceId(String invoiceId);

    Optional<InvoiceFinancialCorrection> findLatestByInvoiceId(String invoiceId);

    InvoiceFinancialCorrection save(InvoiceFinancialCorrection correction);
}
