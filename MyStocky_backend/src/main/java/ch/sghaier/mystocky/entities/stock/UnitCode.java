package ch.sghaier.mystocky.entities.stock;

import java.util.Arrays;
import java.util.Locale;
import java.util.Map;

public enum UnitCode {

    PIECE("piece", "Piece"),
    CARTON("carton", "Carton"),
    PALETTE("palette", "Palette"),
    KILOGRAM("kg", "Kilogramme"),
    GRAM("g", "Gramme"),
    MILLIGRAM("mg", "Milligramme"),
    LITRE("l", "Litre"),
    MILLILITRE("ml", "Millilitre"),
    METRE("m", "M"),
    MILLIMETRE("mm", "Mm"),
    SACHET("sachet", "Sachet"),
    BOUTEILLE("bouteille", "Bouteille"),
    LOT("lot", "Lot"),
    PACK("pack", "Pack"),
    PACKET("packet", "Packet");

    private final String canonicalName;
    private final String displayLabel;

    UnitCode(String canonicalName, String displayLabel) {
        this.canonicalName = canonicalName;
        this.displayLabel = displayLabel;
    }

    public String canonicalName() {
        return canonicalName;
    }

    public String displayLabel() {
        return displayLabel;
    }

    private static final Map<String, UnitCode> ALIASES = buildAliasMap();

    private static Map<String, UnitCode> buildAliasMap() {
        return Map.<String, UnitCode>ofEntries(
                Map.entry("piece", PIECE),
                Map.entry("pcs", PIECE),
                Map.entry("pc", PIECE),
                Map.entry("u", PIECE),
                Map.entry("unite", PIECE),
                Map.entry("unité", PIECE),
                Map.entry("unit", PIECE),
                Map.entry("pièce", PIECE),
                Map.entry("pièces", PIECE),
                Map.entry("pieces", PIECE),
                Map.entry("carton", CARTON),
                Map.entry("cartons", CARTON),
                Map.entry("ctn", CARTON),
                Map.entry("boite", CARTON),
                Map.entry("boîte", CARTON),
                Map.entry("palette", PALETTE),
                Map.entry("palettes", PALETTE),
                Map.entry("pal", PALETTE),
                Map.entry("kg", KILOGRAM),
                Map.entry("kilogramme", KILOGRAM),
                Map.entry("kilogrammes", KILOGRAM),
                Map.entry("kilo", KILOGRAM),
                Map.entry("kilos", KILOGRAM),
                Map.entry("g", GRAM),
                Map.entry("mg", MILLIGRAM),
                Map.entry("l", LITRE),
                Map.entry("litre", LITRE),
                Map.entry("litres", LITRE),
                Map.entry("ml", MILLILITRE),
                Map.entry("m", METRE),
                Map.entry("mm", MILLIMETRE),
                Map.entry("sachet", SACHET),
                Map.entry("sac", SACHET),
                Map.entry("packet", PACKET),
                Map.entry("paquet", PACKET),
                Map.entry("pack", PACK),
                Map.entry("bouteille", BOUTEILLE),
                Map.entry("lot", LOT)
        );
    }

    public static UnitCode fromAlias(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String key = value.trim().toLowerCase(Locale.ROOT);
        return ALIASES.get(key);
    }

    public static boolean isNaturalCountUnit(UnitCode code) {
        return code == PIECE || code == CARTON || code == PALETTE || code == PACKET;
    }

    public static String getDisplayLabel(String normalizedUnit) {
        return Arrays.stream(values())
                .filter(unit -> unit.canonicalName.equals(normalizedUnit))
                .map(UnitCode::displayLabel)
                .findFirst()
                .orElse(normalizedUnit);
    }

    public static boolean isNaturalCountUnit(String normalizedUnit) {
        return "piece".equals(normalizedUnit) || "carton".equals(normalizedUnit) || "palette".equals(normalizedUnit) || "packet".equals(normalizedUnit);
    }
}
