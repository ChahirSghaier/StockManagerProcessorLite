package ch.sghaier.mystocky.dto.service;

import ch.sghaier.mystocky.domain.entity.ServiceExecutionJpa;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ServiceExecutionResponse {
    private String id;
    private String invoiceId;
    private String serviceCode;
    private String serviceLabel;
    private Integer lineIndex;
    private String status;
    private LocalDateTime startDate;
    private LocalDateTime completedDate;
    private LocalDateTime cancelledDate;
    private String cancellationReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public static ServiceExecutionResponse from(ServiceExecutionJpa entity) {
        return ServiceExecutionResponse.builder()
                .id(entity.getId())
                .invoiceId(entity.getInvoiceId())
                .serviceCode(entity.getServiceCode())
                .serviceLabel(entity.getServiceLabel())
                .lineIndex(entity.getLineIndex())
                .status(entity.getStatus())
                .startDate(entity.getStartDate())
                .completedDate(entity.getCompletedDate())
                .cancelledDate(entity.getCancelledDate())
                .cancellationReason(entity.getCancellationReason())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
