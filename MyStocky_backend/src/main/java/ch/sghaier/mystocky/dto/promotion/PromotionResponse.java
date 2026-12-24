package ch.sghaier.mystocky.dto.promotion;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PromotionResponse {
    private Long id;
    private String name;
    private String description;
    private Boolean active;
    private Integer priority;
    private String conditionType;
    private String conditionConfig;
    private String eligibleSegments;
    private String eligibleLoyaltyLevels;
    private String effectType;
    private String effectConfig;
    private LocalDateTime startDate;
    private LocalDateTime endDate;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
