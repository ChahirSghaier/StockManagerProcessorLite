package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.UnitConversionRule;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ProduitValidatorTest {

    private final ProduitValidator validator = new ProduitValidator();

    private static UnitConversionRule rule(String from, String to, String factor) {
        return UnitConversionRule.builder()
                .fromUnit(from)
                .toUnit(to)
                .factor(factor != null ? new BigDecimal(factor) : null)
                .build();
    }

    private static List<UnitConversionRule> rules(UnitConversionRule... rules) {
        return List.of(rules);
    }

    private static Map<String, Object> ruleMap(String from, String to, Object factor) {
        Map<String, Object> rule = new LinkedHashMap<>();
        rule.put("fromUnit", from);
        rule.put("toUnit", to);
        rule.put("factor", factor);
        return rule;
    }

    private static Map<String, Object> unitSystem(String baseUnit, List<Map<String, Object>> rules) {
        Map<String, Object> unitSystem = new LinkedHashMap<>();
        unitSystem.put("baseUnit", baseUnit);
        unitSystem.put("rules", rules);
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", unitSystem);
        return attributs;
    }

    @Test
    void p1ShouldAcceptIntegerFactors() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules(
                rule("packet", "piece", "6"),
                rule("carton", "packet", "24"),
                rule("palette", "carton", "40"))));
    }

    @Test
    void p1ShouldAcceptIntegerScaledFactor() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", "24.0"))));
    }

    @Test
    void p1ShouldRejectDecimalFactor() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", "24.5"))));
    }

    @Test
    void p1ShouldRejectZeroFactor() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", "0"))));
    }

    @Test
    void p1ShouldRejectNegativeFactor() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", "-2"))));
    }

    @Test
    void p1ShouldRejectNullFactor() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", null))));
    }

    @Test
    void p1ShouldRejectSameUnits() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "carton", "24"))));
    }

    @Test
    void p1ShouldRejectUnknownUnit() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("bocal", "piece", "24"))));
    }

    @Test
    void p1ShouldRejectUnknownBaseUnit() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("bocal", rules(
                rule("carton", "piece", "24"))));
    }

    @Test
    void p1ShouldRejectNullBaseUnit() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem(null, rules(
                rule("carton", "piece", "24"))));
    }

    @Test
    void p1ShouldRejectDuplicateRelation() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", "24"),
                rule("carton", "piece", "24"))));
    }

    @Test
    void p1ShouldRejectCycle() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", "24"),
                rule("piece", "carton", "1"))));
    }

    @Test
    void p1ShouldAcceptEmptyRules() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules()));
    }

    @Test
    void p23ShouldAcceptIntegerFactors() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "piece", 24),
                ruleMap("palette", "carton", 40)));
        assertDoesNotThrow(() -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldAcceptIntegerScaledFactor() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "piece", "24.0")));
        assertDoesNotThrow(() -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectDecimalFactor() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "piece", 24.5)));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectZeroFactor() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "piece", 0)));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectNegativeFactor() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "piece", -2)));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectSingleSameUnitRule() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "carton", 24)));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectUnknownUnit() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("bocal", "piece", 24)));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectDuplicateRelation() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "piece", 24),
                ruleMap("carton", "piece", 24)));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectCycle() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "piece", 24),
                ruleMap("piece", "carton", 1)));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectMissingBaseUnitKeyWithRules() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of("rules", List.of(
                ruleMap("carton", "piece", 24))));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectRulesNotAList() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of("baseUnit", "piece", "rules", "carton"));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectMalformedRule() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of("baseUnit", "piece", "rules", List.of("carton")));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectNonNumericFactor() {
        Map<String, Object> attributs = unitSystem("piece", List.of(
                ruleMap("carton", "piece", "abc")));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldRejectMissingFactor() {
        Map<String, Object> rule = new LinkedHashMap<>();
        rule.put("fromUnit", "carton");
        rule.put("toUnit", "piece");
        Map<String, Object> attributs = unitSystem("piece", List.of(rule));
        assertThrows(IllegalArgumentException.class,
                () -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void p23ShouldAcceptUnitSystemWithoutRules() {
        Map<String, Object> attributs = new LinkedHashMap<>();
        attributs.put("unitSystem", Map.of("baseUnit", "piece"));
        assertDoesNotThrow(() -> validator.validateCompositeUnitSystemRules(attributs, null, null));
    }

    @Test
    void shouldAcceptComplete4TierPackagingChain() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules(
                rule("packet", "piece", "6"),
                rule("carton", "packet", "12"),
                rule("palette", "carton", "20"))));
    }

    @Test
    void shouldAcceptPacketWithSinglePiece() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules(
                rule("packet", "piece", "1"),
                rule("carton", "packet", "24"))));
    }

    @Test
    void shouldRejectInvertedHierarchy_packetToCarton() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("packet", "carton", "12"),
                rule("carton", "piece", "24"))));
    }

    @Test
    void shouldRejectInvertedHierarchy_pieceToCarton() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("piece", "carton", "24"))));
    }

    @Test
    void shouldRejectInvertedHierarchy_cartonToPalette() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "palette", "40"),
                rule("palette", "piece", "960"))));
    }

    @Test
    void shouldRejectIncompatibleFamilies_kgToPiece() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("kg", "piece", "10"))));
    }

    @Test
    void t1ShouldAcceptSimpleChain() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", "24"))));
    }

    @Test
    void t2ShouldAcceptMultiHopChain() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules(
                rule("palette", "carton", "20"),
                rule("carton", "piece", "24"))));
    }

    @Test
    void t3ShouldAcceptTwoConsistentPaths() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules(
                rule("palette", "carton", "20"),
                rule("carton", "piece", "24"),
                rule("palette", "piece", "480"))));
    }

    @Test
    void t4ShouldRejectTwoContradictoryPaths() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("palette", "carton", "20"),
                rule("carton", "piece", "24"),
                rule("palette", "piece", "400"))));
    }

    @Test
    void t5ShouldRejectSameArcContradiction() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("carton", "piece", "24"),
                rule("carton", "piece", "12"))));
    }

    @Test
    void t7ShouldRejectUnresolvedUnit() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUnitSystem("piece", rules(
                rule("palette", "carton", "20"))));
    }

    @Test
    void t9ShouldAcceptSimpleProductNoRules() {
        assertDoesNotThrow(() -> validator.validateUnitSystem("piece", rules()));
    }
}
