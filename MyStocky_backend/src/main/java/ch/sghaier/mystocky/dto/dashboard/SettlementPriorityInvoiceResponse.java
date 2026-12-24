package ch.sghaier.mystocky.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SettlementPriorityInvoiceResponse {
    private String id;
    private String invoiceNumber;
    private String supplier;
    private String status;
    private BigDecimal remainingAmount;
    private LocalDate dueDate;
    private int overdueDays;
    private boolean hasDocument;
    private boolean documentRequired;
    private int priorityScore;
    private String priorityLevel;
    private String reason;
}
