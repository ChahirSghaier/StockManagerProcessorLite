package ch.sghaier.mystocky.mappers;

import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import ch.sghaier.mystocky.dto.crm.CustomerResponse;
import org.springframework.stereotype.Component;

@Component
public class CustomerMapper {

    public CustomerResponse toResponse(CustomerJpa entity) {
        if (entity == null) return null;
        return CustomerResponse.builder()
                .id(entity.getId())
                .code(entity.getCode())
                .fullName(entity.getFullName())
                .phone(entity.getPhone())
                .email(entity.getEmail())
                .segment(entity.getSegment())
                .loyaltyLevel(entity.getLoyaltyLevel())
                .active(entity.getActive())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
