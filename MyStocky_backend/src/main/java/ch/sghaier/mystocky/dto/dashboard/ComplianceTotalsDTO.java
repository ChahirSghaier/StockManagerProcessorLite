package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ComplianceTotalsDTO {
    private long invoices;
    private long withDocument;
    private long documentRequiredInvoices;
    private long documentCompliantInvoices;
    private long withReference;
    private long pending;
    private long paid;
    private long ocrValidated;
    private long digitallySigned;
}
