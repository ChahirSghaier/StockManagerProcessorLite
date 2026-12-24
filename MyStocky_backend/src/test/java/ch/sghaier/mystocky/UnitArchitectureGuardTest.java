package ch.sghaier.mystocky;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

@DisplayName("Architecture Guard")
class UnitArchitectureGuardTest {

    private static final Path MAIN_SRC = Paths.get("src/main/java/ch/sghaier/mystocky");

    private static final Set<String> WHITELIST_SUFFIXES = Set.of(
            "/utilities/",
            "/entities/",
            "/exception/",
            "/dto/",
            "/migration/"
    );

    // UnitHierarchyEngine.labelForUnit() encapsule une politique d'affichage
    // (normalisation + capitalisation + fallback "Unite") que UnitCode.getDisplayLabel()
    // ne couvre pas. Conserver comme dette documentée — redesign ultérieur si besoin.
    private static final Set<String> LABEL_WRAPPER_VIOLATIONS = Set.of(
            "UnitHierarchyEngine.java",
            "ProduitValidator.java"
    );

    private static final Pattern UNIT_COMPARISON = Pattern.compile(
            "\"(piece|carton|kg|litre|lot|pack|palette|sachet|bouteille|pi[èe]ce|kilo|kilogram)\"\\s*\\.\\s*(equals|equalsIgnoreCase)"
            + "|\\.\\s*(equals|equalsIgnoreCase)\\s*\\(\"(piece|carton|kg|litre|lot|pack|palette|sachet|bouteille|pi[èe]ce|kilo|kilogram)"
            + "|case\\s+\"(piece|carton|kg|litre|lot|pack|palette|sachet|bouteille|pi[èe]ce|kilo|kilogram)\"",
            Pattern.CASE_INSENSITIVE
    );

    private static List<String> violations;

    @BeforeAll
    static void scanAllSources() throws IOException {
        violations = new ArrayList<>();
        if (!Files.exists(MAIN_SRC)) return;

        try (Stream<Path> files = Files.walk(MAIN_SRC)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .filter(p -> WHITELIST_SUFFIXES.stream().noneMatch(w -> p.toString().replace("\\", "/").contains(w)))
                    .forEach(UnitArchitectureGuardTest::checkFile);
        }
    }

    private static void checkFile(Path file) {
        try {
            String content = Files.readString(file);
            if (UNIT_COMPARISON.matcher(content).find()) {
                String relative = MAIN_SRC.relativize(file).toString().replace("\\", "/");
                violations.add(relative);
            }
        } catch (IOException e) {
            // skip unreadable
        }
    }

    @Test
    @DisplayName("Aucune nouvelle comparaison directe d'unités hors whitelist")
    void noNewDirectUnitComparisons() {
        List<String> newViolations = violations.stream()
                .filter(v -> LABEL_WRAPPER_VIOLATIONS.stream().noneMatch(v::endsWith))
                .toList();

        assertTrue(newViolations.isEmpty(),
                "NOUVELLES comparaisons string d'unités détectées (doivent utiliser UnitNormalizer/UnitResolver) :\n  "
                        + String.join("\n  ", newViolations));
    }

    @Test
    @DisplayName("Liste des violations connues à refactorer en Phase 2B")
    void knownViolationsListed() {
        if (!violations.isEmpty()) {
            System.out.println("=== Violations connues (à refactorer Phase 2B) ===");
            violations.forEach(v -> System.out.println("  - " + v));
        }
    }

    // === Règles d'enforcement Phase 2B ===

    private static final Pattern PRIVATE_NORMALIZE_UNIT = Pattern.compile(
            "private\\s+String\\s+normalizeUnit\\s*\\("
    );

    private static final Pattern LOCAL_LABEL_FOR_UNIT = Pattern.compile(
            "(private|static)\\s+String\\s+labelForUnit\\s*\\("
    );

    private static final Pattern SET_OF_NATURAL_COUNT = Pattern.compile(
            "Set\\.of\\(\"piece\",\\s*\"carton\",\\s*\"palette\"\\)"
    );

    private static final Pattern CONTROLLER_REPO_FIELD = Pattern.compile(
            "private\\s+final\\s+Jpa\\w+Repository\\s+\\w+"
    );

    @Test
    @DisplayName("Interdiction : normalizeUnit() privé hors whitelist")
    void noPrivateNormalizeUnit() throws IOException {
        assertEquals(0, scanForPattern(PRIVATE_NORMALIZE_UNIT),
                "private normalizeUnit() interdit — utiliser UnitNormalizer.normalize()");
    }

    @Test
    @DisplayName("Interdiction : labelForUnit() local hors whitelist")
    void noLocalLabelForUnit() throws IOException {
        assertEquals(0, scanForPattern(LOCAL_LABEL_FOR_UNIT),
                "labelForUnit() local interdit — utiliser UnitCode.getDisplayLabel()");
    }

    @Test
    @DisplayName("Interdiction : Set.of(\"piece\",\"carton\",\"palette\")")
    void noSetOfNaturalCount() throws IOException {
        assertEquals(0, scanForPattern(SET_OF_NATURAL_COUNT),
                "Set.of(\"piece\",\"carton\",\"palette\") interdit — utiliser UnitCode.isNaturalCountUnit()");
    }

    @Test
    @DisplayName("Interdiction : controller avec injection directe de repository")
    void noControllerRepositoryDependency() throws IOException {
        Path controllersDir = MAIN_SRC.resolve("controllers");
        if (!Files.exists(controllersDir)) return;

        List<String> violations = new ArrayList<>();
        try (Stream<Path> files = Files.walk(controllersDir)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .forEach(p -> {
                        try {
                            String content = Files.readString(p);
                            if (CONTROLLER_REPO_FIELD.matcher(content).find()) {
                                violations.add(controllersDir.relativize(p).toString().replace("\\", "/"));
                            }
                        } catch (IOException e) {
                            // skip
                        }
                    });
        }

        assertTrue(violations.isEmpty(),
                "Controllers ne doivent pas injecter directement de repository JPA (utiliser un service) :\n  "
                        + String.join("\n  ", violations));
    }

    // === Step 2.3 — CQS Guard (@Intent + HTTP verb coherence) ===

    private record EndpointInfo(String file, String methodName, String httpVerb, String intentType, int lineNumber) {}

    private static final Pattern GET_MAPPING = Pattern.compile("@GetMapping\\b");
    private static final Pattern POST_MAPPING = Pattern.compile("@PostMapping\\b");
    private static final Pattern PUT_MAPPING = Pattern.compile("@PutMapping\\b");
    private static final Pattern PATCH_MAPPING = Pattern.compile("@PatchMapping\\b");
    private static final Pattern DELETE_MAPPING = Pattern.compile("@DeleteMapping\\b");
    private static final Pattern INTENT_ANNOT = Pattern.compile("@Intent\\(IntentType\\.(\\w+)\\)");

    private static final Set<String> ALLOWED_GET_INTENTS = Set.of("LOOKUP", "PROJECTION", "EXPORT", "SYSTEM", "ADMIN");
    private static final Set<String> BLOCKED_POST_INTENTS = Set.of("LOOKUP", "PROJECTION");
    private static final Set<String> ALLOWED_POST_INTENTS = Set.of("MUTATION", "ADMIN", "SYSTEM", "EXPORT");
    private static final Set<String> WRITE_VERBS = Set.of("PUT", "PATCH", "DELETE");

    private static List<EndpointInfo> endpoints;

    @BeforeAll
    static void scanControllerEndpoints() throws IOException {
        endpoints = new ArrayList<>();
        Path controllersDir = MAIN_SRC.resolve("controllers");
        if (!Files.exists(controllersDir)) return;

        try (Stream<Path> files = Files.walk(controllersDir)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .forEach(UnitArchitectureGuardTest::parseController);
        }
    }

    private static void parseController(Path file) {
        try {
            String content = Files.readString(file);
            String relative = MAIN_SRC.relativize(file).toString().replace("\\", "/");
            String[] lines = content.split("\n", -1);

            for (int i = 0; i < lines.length; i++) {
                String trimmed = lines[i].trim();
                String httpVerb = null;
                if (GET_MAPPING.matcher(trimmed).find()) httpVerb = "GET";
                else if (POST_MAPPING.matcher(trimmed).find()) httpVerb = "POST";
                else if (PUT_MAPPING.matcher(trimmed).find()) httpVerb = "PUT";
                else if (PATCH_MAPPING.matcher(trimmed).find()) httpVerb = "PATCH";
                else if (DELETE_MAPPING.matcher(trimmed).find()) httpVerb = "DELETE";
                if (httpVerb == null) continue;

                String intent = findIntent(lines, i);
                String methodName = findMethodName(lines, i + 1);
                endpoints.add(new EndpointInfo(relative, methodName, httpVerb, intent, i + 1));
            }
        } catch (IOException e) {
            // skip unreadable
        }
    }

    private static String findIntent(String[] lines, int mappingIndex) {
        // @Intent is placed AFTER the mapping annotation
        for (int i = mappingIndex + 1; i < Math.min(mappingIndex + 8, lines.length); i++) {
            String t = lines[i].trim();
            if (t.startsWith("@Intent(")) {
                var m = INTENT_ANNOT.matcher(t);
                if (m.find()) return m.group(1);
            }
            if (!t.startsWith("@") && !t.isEmpty()) return null;
        }
        return null;
    }

    private static String findMethodName(String[] lines, int startIndex) {
        for (int i = startIndex; i < Math.min(startIndex + 8, lines.length); i++) {
            String t = lines[i].trim();
            if (t.contains("(") && t.contains(")") && !t.startsWith("@")) {
                String beforeParen = t.substring(0, t.indexOf('(')).trim();
                String[] parts = beforeParen.split("\\s+");
                if (parts.length > 0) {
                    String candidate = parts[parts.length - 1];
                    if (Pattern.matches("[a-z]\\w*", candidate)) return candidate;
                }
            }
        }
        return "unknown";
    }

    @Test
    @DisplayName("CQS L1 — Chaque endpoint doit avoir @Intent")
    void allEndpointsHaveIntent() {
        List<String> missing = endpoints.stream()
                .filter(e -> e.intentType() == null)
                .map(e -> String.format("  %s:%d %s %s()", e.file(), e.lineNumber(), e.httpVerb(), e.methodName()))
                .toList();
        assertTrue(missing.isEmpty(),
                "Endpoints sans @Intent (doivent être annotés avec @Intent(IntentType.XXX)) :\n"
                        + String.join("\n", missing));
    }

    @Test
    @DisplayName("CQS L2 — Cohérence HTTP ↔ Intent")
    void httpVerbIntentCoherence() {
        List<String> violations = new ArrayList<>();

        for (EndpointInfo e : endpoints) {
            if (e.intentType() == null) continue;
            String verb = e.httpVerb();
            String intent = e.intentType();

            if ("GET".equals(verb) && "MUTATION".equals(intent)) {
                violations.add(String.format("  %s:%d GET %s() — MUTATION interdit sur GET", e.file(), e.lineNumber(), e.methodName()));
            }
            if ("POST".equals(verb)) {
                if (BLOCKED_POST_INTENTS.contains(intent)) {
                    violations.add(String.format("  %s:%d POST %s() — %s interdit sur POST (utiliser MUTATION, ADMIN ou SYSTEM)",
                            e.file(), e.lineNumber(), e.methodName(), intent));
                }
            }
            if (WRITE_VERBS.contains(verb) && (!"MUTATION".equals(intent) && !"ADMIN".equals(intent) && !"SYSTEM".equals(intent))) {
                violations.add(String.format("  %s:%d %s %s() — %s interdit sur %s (doit être MUTATION)",
                        e.file(), e.lineNumber(), verb, e.methodName(), intent, verb));
            }
        }

        assertTrue(violations.isEmpty(),
                "Violations de cohérence HTTP ↔ Intent :\n" + String.join("\n", violations));
    }

    @Test
    @DisplayName("CQS L3 — Rapport de couverture @Intent")
    void intentCoverageReport() {
        Map<String, Integer> counts = new TreeMap<>();
        for (EndpointInfo e : endpoints) {
            String key = e.intentType() != null ? e.intentType() : "NO_INTENT";
            counts.merge(key, 1, Integer::sum);
        }

        System.out.println("\n=== Rapport de couverture @Intent ===");
        System.out.printf("  %-15s %s%n", "Intent", "Count");
        System.out.println("  " + "-".repeat(23));
        counts.forEach((intent, count) -> System.out.printf("  %-15s %d%n", intent, count));
        System.out.println("  " + "-".repeat(23));
        System.out.printf("  %-15s %d%n", "TOTAL", endpoints.size());

        if (!endpoints.isEmpty()) {
            assertTrue(counts.containsKey("MUTATION") || counts.containsKey("LOOKUP") || counts.containsKey("PROJECTION"),
                    "Aucun endpoint trouvé avec une intention valide — vérifier le scan");
        }
    }

    // === Domain Safety Gate — P3 ===

    private static final Pattern NEW_STOCK_LOCATION = Pattern.compile("new\\s+StockLocationJpa\\s*\\(\\s*\\)");

    private static final Set<String> LOCATION_CREATION_ALLOWED = Set.of(
            "LocationFactory.java"
    );

    @Test
    @DisplayName("Domain Safety Gate : new StockLocationJpa() réservé à LocationFactory")
    void noDirectStockLocationCreationOutsideFactory() throws IOException {
        if (!Files.exists(MAIN_SRC)) return;

        List<String> violations = new ArrayList<>();
        try (Stream<Path> files = Files.walk(MAIN_SRC)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .filter(p -> LOCATION_CREATION_ALLOWED.stream().noneMatch(a -> p.toString().endsWith(a)))
                    .forEach(p -> {
                        try {
                            String content = Files.readString(p);
                            if (NEW_STOCK_LOCATION.matcher(content).find()) {
                                violations.add(MAIN_SRC.relativize(p).toString().replace("\\", "/"));
                            }
                        } catch (IOException e) {
                            // skip
                        }
                    });
        }

        assertTrue(violations.isEmpty(),
                "new StockLocationJpa() interdit hors de LocationFactory. Violations :\n  "
                        + String.join("\n  ", violations));
    }

    @Test
    @DisplayName("Architecture Guard : Aucun contrôleur public ou DTO public ne doit exposer warehouseCode")
    void noWarehouseInPublicControllersAndDtos() throws IOException {
        if (!Files.exists(MAIN_SRC)) return;

        List<String> violations = new ArrayList<>();
        Pattern publicWarehousePattern = Pattern.compile("public\\s+.*[Ww]arehouse(Code|Response|Request)");

        try (Stream<Path> files = Files.walk(MAIN_SRC)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .filter(p -> {
                        String normalized = p.toString().replace("\\", "/");
                        return (normalized.contains("/controllers/"))
                                || normalized.contains("/dto/facture/")
                                || normalized.contains("/dto/stock/");
                    })
                    .forEach(p -> {
                        try {
                            String content = Files.readString(p);
                            if (!content.contains("@Hidden") && publicWarehousePattern.matcher(content).find()) {
                                violations.add(MAIN_SRC.relativize(p).toString().replace("\\", "/"));
                            }
                        } catch (IOException e) {
                            // skip
                        }
                    });
        }

        assertTrue(violations.isEmpty(),
                "Violation de l'ADR-005 : Des API/DTOs publics exposent encore Warehouse :\n  "
                        + String.join("\n  ", violations));
    }

    // === ADR-005 Phase 1.5 — Warehouse Confinement ===

    private static final Set<String> WAREHOUSE_ALLOWED_PACKAGES = Set.of(
            "/services/database/"
    );

    private static final Set<String> WAREHOUSE_KNOWN_VIOLATIONS = Set.of(
    );

    private static final Pattern WAREHOUSE_IMPORT = Pattern.compile(
            "import\\s+ch\\.sghaier\\.mystocky\\.(domain\\.entity\\.Warehouse|domain\\.jparepo\\.JpaWarehouseRepository|dto\\.admin\\.Warehouse)"
    );

    @Test
    @DisplayName("ADR-005 : Aucune nouvelle dépendance Warehouse dans les services métier")
    void noNewWarehouseInBusinessServices() throws IOException {
        if (!Files.exists(MAIN_SRC)) return;

        List<String> violations = new ArrayList<>();

        try (Stream<Path> files = Files.walk(MAIN_SRC)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .filter(p -> {
                        String normalized = p.toString().replace("\\", "/");
                        // Exclure les packages autorisés
                        if (WAREHOUSE_ALLOWED_PACKAGES.stream().anyMatch(normalized::contains)) {
                            return false;
                        }
                        return true;
                    })
                    .forEach(p -> {
                        try {
                            String content = Files.readString(p);
                            if (WAREHOUSE_IMPORT.matcher(content).find()) {
                                String relative = MAIN_SRC.relativize(p).toString().replace("\\", "/");
                                if (WAREHOUSE_KNOWN_VIOLATIONS.stream().noneMatch(relative::endsWith)) {
                                    violations.add(relative);
                                }
                            }
                        } catch (IOException e) {
                            // skip
                        }
                    });
        }

        assertTrue(violations.isEmpty(),
                "NOUVELLES dépendances Warehouse dans des services métier (interdites par ADR-005) :\n  "
                        + String.join("\n  ", violations));
    }

    // === Phase 1.5 — Setup Bootstrap Validation ===

    private static final Pattern SETUP_DTO_WAREHOUSE = Pattern.compile(
            "(warehouse|entrep[ôo]t|Warehouse)[Rr]equest|[Ww]arehouse[Rr]esponse"
    );

    @Test
    @DisplayName("Phase 1.5 : Aucun DTO de setup n'expose Warehouse")
    void noWarehouseInSetupDtos() throws IOException {
        if (!Files.exists(MAIN_SRC)) return;

        Path setupDtoDir = MAIN_SRC.resolve("dto/setup");
        if (!Files.exists(setupDtoDir)) return;

        List<String> violations = new ArrayList<>();
        try (Stream<Path> files = Files.walk(setupDtoDir)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .forEach(p -> {
                        try {
                            String content = Files.readString(p);
                            if (SETUP_DTO_WAREHOUSE.matcher(content).find()) {
                                violations.add(MAIN_SRC.relativize(p).toString().replace("\\", "/"));
                            }
                        } catch (IOException e) {
                            // skip
                        }
                    });
        }

        assertTrue(violations.isEmpty(),
                "Les DTOs de setup ne doivent pas exposer Warehouse :\n  "
                        + String.join("\n  ", violations));
    }

    @Test
    @DisplayName("Phase 1.5 : setupState et locationRequest ne contiennent pas warehouseCode")
    void setupLocationStepDoesNotUseWarehouse() throws IOException {
        if (!Files.exists(MAIN_SRC)) return;

        Path setupDtoDir = MAIN_SRC.resolve("dto/setup");
        if (!Files.exists(setupDtoDir)) return;

        List<String> violations = new ArrayList<>();
        Pattern warehouseField = Pattern.compile("warehouse(Id|Code)");

        try (Stream<Path> files = Files.walk(setupDtoDir)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .forEach(p -> {
                        try {
                            String content = Files.readString(p);
                            if (warehouseField.matcher(content).find()) {
                                violations.add(MAIN_SRC.relativize(p).toString().replace("\\", "/"));
                            }
                        } catch (IOException e) {
                            // skip
                        }
                    });
        }

        assertTrue(violations.isEmpty(),
                "Les DTOs de setup ne doivent pas contenir warehouseId/warehouseCode :\n  "
                        + String.join("\n  ", violations));
    }

    @Test
    @DisplayName("ADR-005 : Rapport des dépendances Warehouse connues à refactorer")
    void knownWarehouseViolationsReport() throws IOException {
        if (!Files.exists(MAIN_SRC)) return;

        List<String> currentViolations = new ArrayList<>();

        try (Stream<Path> files = Files.walk(MAIN_SRC)) {
            files.filter(p -> p.toString().endsWith(".java"))
                    .filter(p -> {
                        String normalized = p.toString().replace("\\", "/");
                        return WAREHOUSE_ALLOWED_PACKAGES.stream().noneMatch(normalized::contains);
                    })
                    .forEach(p -> {
                        try {
                            String content = Files.readString(p);
                            if (WAREHOUSE_IMPORT.matcher(content).find()) {
                                String relative = MAIN_SRC.relativize(p).toString().replace("\\", "/");
                                currentViolations.add(relative);
                            }
                        } catch (IOException e) {
                            // skip
                        }
                    });
        }

        if (!currentViolations.isEmpty()) {
            System.out.println("\n=== Dépendances Warehouse connues (à refactorer en Option A) ===");
            currentViolations.forEach(v -> System.out.println("  - " + v));
        }
    }

    private static long scanForPattern(Pattern pattern) throws IOException {
        if (!Files.exists(MAIN_SRC)) return 0;
        try (Stream<Path> files = Files.walk(MAIN_SRC)) {
            return files.filter(p -> p.toString().endsWith(".java"))
                    .filter(p -> WHITELIST_SUFFIXES.stream().noneMatch(w -> p.toString().replace("\\", "/").contains(w)))
                    .filter(p -> LABEL_WRAPPER_VIOLATIONS.stream().noneMatch(k -> p.toString().endsWith(k)))
                    .filter(p -> {
                        try {
                            return pattern.matcher(Files.readString(p)).find();
                        } catch (IOException e) {
                            return false;
                        }
                    })
                    .count();
        }
    }
}
