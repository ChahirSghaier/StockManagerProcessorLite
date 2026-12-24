package ch.sghaier.mystocky.dto.produit;

import java.math.BigDecimal;

public record LocationStockInfo(String code, String label, String unit, BigDecimal quantity) {}
