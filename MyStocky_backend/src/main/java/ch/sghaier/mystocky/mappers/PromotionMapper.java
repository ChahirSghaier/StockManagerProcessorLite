package ch.sghaier.mystocky.mappers;

import ch.sghaier.mystocky.domain.entity.PromotionDefinitionJpa;
import ch.sghaier.mystocky.dto.promotion.PromotionResponse;
import org.springframework.stereotype.Component;

@Component
public class PromotionMapper {

    public PromotionResponse toResponse(PromotionDefinitionJpa entity) {
        if (entity == null) return null;
        return PromotionResponse.builder()
                .id(entity.getId())
                .name(entity.getName())
                .description(entity.getDescription())
                .active(entity.getActive())
                .priority(entity.getPriority())
                .conditionType(entity.getConditionType())
                .conditionConfig(entity.getConditionConfig())
                .eligibleSegments(entity.getEligibleSegments())
                .eligibleLoyaltyLevels(entity.getEligibleLoyaltyLevels())
                .effectType(entity.getEffectType())
                .effectConfig(entity.getEffectConfig())
                .startDate(entity.getStartDate())
                .endDate(entity.getEndDate())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
