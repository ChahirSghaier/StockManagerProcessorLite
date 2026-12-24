package ch.sghaier.mystocky.dto.service;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ServiceDefinitionResponse {
    private String id;
    private String code;
    private String label;
    private Double defaultUnitPrice;
    private String unit;
    private Boolean taxable;
    private Boolean active;
    private Boolean billable;
    private Boolean mandatory;
    private Integer sortOrder;
    private Integer estimatedDurationMinutes;
    private Double defaultCost;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
