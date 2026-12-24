package ch.sghaier.mystocky.mappers;

import ch.sghaier.mystocky.domain.entity.ServiceDefinitionJpa;
import ch.sghaier.mystocky.dto.service.ServiceDefinitionResponse;
import org.springframework.stereotype.Component;

@Component
public class ServiceDefinitionMapper {

    public ServiceDefinitionResponse toResponse(ServiceDefinitionJpa entity) {
        if (entity == null) return null;
        return ServiceDefinitionResponse.builder()
                .id(entity.getId())
                .code(entity.getCode())
                .label(entity.getLabel())
                .defaultUnitPrice(entity.getDefaultUnitPrice())
                .unit(entity.getUnit())
                .taxable(entity.getTaxable())
                .active(entity.getActive())
                .billable(entity.getBillable())
                .mandatory(entity.getMandatory())
                .sortOrder(entity.getSortOrder())
                .estimatedDurationMinutes(entity.getEstimatedDurationMinutes())
                .defaultCost(entity.getDefaultCost())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
