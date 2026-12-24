package ch.sghaier.mystocky.utilities;

import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.exception.UnknownUnitException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class UnitNormalizerTest {

    @ParameterizedTest
    @CsvSource(delimiter = '→', value = {
            "u → piece",
            "unite → piece",
            "unité → piece",
            "unit → piece",
            "pcs → piece",
            "pc → piece",
            "pièce → piece",
            "pièces → piece",
            "pieces → piece",
            "PIECE → piece",
            "Pc → piece",
            "Pièce → piece",
            "Pièces → piece",
            "UNITE → piece",
            "Unité → piece",
            "litre → l",
            "litres → l",
            "LITRE → l",
            "Litre → l",
            "kilogramme → kg",
            "kilogrammes → kg",
            "kilo → kg",
            "kilos → kg",
            "KILO → kg",
            "Kilogramme → kg",
            "carton → carton",
            "CARTON → carton",
            "cartons → carton",
            "palette → palette",
            "PALETTE → palette",
            "palettes → palette",
            "packet → packet",
            "boîte → boîte",
            "sachet → sachet",
    })
    void normalize_mapsToCanonicalForm(String input, String expected) {
        assertEquals(expected, UnitNormalizer.normalize(input));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '→', value = {
            " piece → piece",
            "  PIECE  → piece",
    })
    void normalize_trimsWhitespace(String input, String expected) {
        assertEquals(expected, UnitNormalizer.normalize(input));
    }

    @Test
    void normalize_null_returnsDefault() {
        assertEquals("piece", UnitNormalizer.normalize(null));
    }

    @Test
    void normalize_blank_returnsDefault() {
        assertEquals("piece", UnitNormalizer.normalize("   "));
    }

    @Test
    void normalize_empty_returnsDefault() {
        assertEquals("piece", UnitNormalizer.normalize(""));
    }

    @Test
    void normalize_unknownUnit_passesThroughTrimmedLowercase() {
        assertEquals("bouteille", UnitNormalizer.normalize("Bouteille"));
        assertEquals("foo", UnitNormalizer.normalize("  FOO  "));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '→', value = {
            "piece → true",
            "carton → true",
            "palette → true",
            "kg → false",
            "l → false",
            "packet → true",
    })
    void isNaturalCountUnit_returnsTrueForCountUnits(String unit, boolean expected) {
        assertEquals(expected, UnitNormalizer.isNaturalCountUnit(unit));
    }

    @Test
    void isNaturalCountUnit_null_returnsFalse() {
        assertFalse(UnitNormalizer.isNaturalCountUnit(null));
    }

    @Test
    void isNaturalCountUnit_unknownUnit_returnsFalse() {
        assertFalse(UnitNormalizer.isNaturalCountUnit("bouteille"));
    }

    @Test
    void hasFractionalPart_null_returnsFalse() {
        assertFalse(UnitNormalizer.hasFractionalPart(null));
    }

    @Test
    void hasFractionalPart_integer_returnsFalse() {
        assertFalse(UnitNormalizer.hasFractionalPart(new BigDecimal("5")));
        assertFalse(UnitNormalizer.hasFractionalPart(new BigDecimal("0")));
        assertFalse(UnitNormalizer.hasFractionalPart(new BigDecimal("100")));
    }

    @Test
    void hasFractionalPart_withFraction_returnsTrue() {
        assertTrue(UnitNormalizer.hasFractionalPart(new BigDecimal("5.5")));
        assertTrue(UnitNormalizer.hasFractionalPart(new BigDecimal("0.1")));
    }

    @Test
    void hasFractionalPart_trailingZeros_strippedCorrectly() {
        assertFalse(UnitNormalizer.hasFractionalPart(new BigDecimal("3.00")));
    }

    /* ============== Phase 1: UnitCode canonical ============== */

    @ParameterizedTest
    @CsvSource(delimiter = '→', value = {
            "u → PIECE",
            "unite → PIECE",
            "unité → PIECE",
            "unit → PIECE",
            "pcs → PIECE",
            "pc → PIECE",
            "pièce → PIECE",
            "pieces → PIECE",
            "PIECE → PIECE",
            "U → PIECE",
            "carton → CARTON",
            "CARTON → CARTON",
            "cartons → CARTON",
            "ctn → CARTON",
            "palette → PALETTE",
            "PALETTE → PALETTE",
            "palettes → PALETTE",
            "pal → PALETTE",
            "kg → KILOGRAM",
            "KILOGRAMME → KILOGRAM",
            "kilo → KILOGRAM",
            "g → GRAM",
            "mg → MILLIGRAM",
            "l → LITRE",
            "litre → LITRE",
            "ml → MILLILITRE",
            "m → METRE",
            "mm → MILLIMETRE",
            "sachet → SACHET",
            "packet → PACKET",
            "paquet → PACKET",
            "pack → PACK",
            "bouteille → BOUTEILLE",
            "lot → LOT",
    })
    void normalizeToCode_mapsAliasToUnitCode(String input, String expectedName) {
        assertEquals(UnitCode.valueOf(expectedName), UnitNormalizer.normalizeToCode(input));
    }

    @Test
    void normalizeToCode_null_returnsNull() {
        assertNull(UnitNormalizer.normalizeToCode(null));
    }

    @Test
    void normalizeToCode_blank_returnsNull() {
        assertNull(UnitNormalizer.normalizeToCode("   "));
    }

    @Test
    void normalizeToCode_empty_returnsNull() {
        assertNull(UnitNormalizer.normalizeToCode(""));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "unknown_unit",
            "FOO",
            "totally_unknown",
            "xyz",
    })
    void normalizeToCode_throwsForUnknownUnit(String input) {
        assertThrows(UnknownUnitException.class, () -> UnitNormalizer.normalizeToCode(input));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '→', value = {
            "PIECE → piece",
            "CARTON → carton",
            "PALETTE → palette",
            "KILOGRAM → kg",
            "LITRE → l",
            "SACHET → sachet",
    })
    void toCanonicalString_returnsExpected(UnitCode code, String expected) {
        assertEquals(expected, UnitNormalizer.toCanonicalString(code));
    }

    @Test
    void toCanonicalString_null_returnsNull() {
        assertNull(UnitNormalizer.toCanonicalString(null));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '→', value = {
            "PIECE → Piece",
            "CARTON → Carton",
            "KILOGRAM → Kilogramme",
            "LITRE → Litre",
    })
    void getDisplayLabel_returnsExpected(UnitCode code, String expected) {
        assertEquals(expected, UnitNormalizer.getDisplayLabel(code));
    }

    @Test
    void getDisplayLabel_null_returnsNull() {
        assertNull(UnitNormalizer.getDisplayLabel(null));
    }
}
