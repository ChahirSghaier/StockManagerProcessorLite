package ch.sghaier.mystocky.dto.reports;

import ch.sghaier.mystocky.entities.facture.FactureStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

/**
 * Contractual filters for the report preview endpoint.
 * Every field is optional; absent fields fall back to the documented defaults
 * (sales window = current month, products = active only, audit window = current month).
 * The preview response MUST reflect these filters — no decorative inputs.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReportPreviewCriteria {

    private LocalDate salesDateFrom;
    private LocalDate salesDateTo;
    private FactureStatus salesStatus;

    private Boolean productsActiveOnly;
    private Integer productsStockMin;

    private LocalDate auditDateFrom;
    private LocalDate auditDateTo;
    private String auditAction;
}
