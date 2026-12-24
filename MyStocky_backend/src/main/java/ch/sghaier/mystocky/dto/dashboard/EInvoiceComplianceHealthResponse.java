package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EInvoiceComplianceHealthResponse {
    private double score;
    private String level;
    private String source;
    private LocalDateTime checkedAt;
    private List<ComplianceCheckResultDTO> checks;
    private List<String> warnings;
    private ComplianceTotalsDTO totals;
    private boolean settlementActionRequired;
    private String settlementRoute;
    private String settlementReason;
}
