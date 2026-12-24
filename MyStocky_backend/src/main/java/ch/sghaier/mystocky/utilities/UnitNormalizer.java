package ch.sghaier.mystocky.utilities;

import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.exception.UnknownUnitException;

import java.util.Locale;

public final class UnitNormalizer {

    public static final String DEFAULT_BASE_UNIT = "piece";

    private UnitNormalizer() {
    }

    public static String normalize(String value) {
        if (value == null || value.isBlank()) {
            return DEFAULT_BASE_UNIT;
        }
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "u", "unite", "unité", "unit", "pcs", "pc", "pièce", "pièces", "pieces" -> "piece";
            case "litre", "litres" -> "l";
            case "kilogramme", "kilogrammes", "kilo", "kilos" -> "kg";
            case "cartons" -> "carton";
            case "palettes" -> "palette";
            case "packet", "paquet" -> "packet";
            default -> normalized;
        };
    }

    public static UnitCode normalizeToCode(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        UnitCode code = UnitCode.fromAlias(value);
        if (code == null) {
            throw new UnknownUnitException(value);
        }
        return code;
    }

    public static String toCanonicalString(UnitCode code) {
        return code != null ? code.canonicalName() : null;
    }

    public static String getDisplayLabel(UnitCode code) {
        return code != null ? code.displayLabel() : null;
    }

    public static boolean isNaturalCountUnit(String unit) {
        if (unit == null) return false;
        String n = normalize(unit);
        return "piece".equals(n) || "packet".equals(n) || "carton".equals(n) || "palette".equals(n);
    }

    public static boolean hasFractionalPart(java.math.BigDecimal value) {
        if (value == null) return false;
        return value.stripTrailingZeros().scale() > 0;
    }
}
