package ch.sghaier.mystocky.dto.audit;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record UnitAuditEntry(
    String productId,
    String locationCode,
    String unitName,
    String unitCode,
    UnitAuditClassification classification
) {}
