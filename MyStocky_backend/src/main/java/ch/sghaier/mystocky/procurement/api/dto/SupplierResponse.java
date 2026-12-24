package ch.sghaier.mystocky.procurement.api.dto;

public record SupplierResponse(
    String id,
    String name,
    String code,
    String matriculeFiscal,
    String contactEmail,
    String phone,
    boolean active
) {}
