package ch.sghaier.mystocky.procurement.api.dto;

public record CreateSupplierRequest(
    String name,
    String code,
    String matriculeFiscal,
    String contactEmail,
    String phone
) {}
