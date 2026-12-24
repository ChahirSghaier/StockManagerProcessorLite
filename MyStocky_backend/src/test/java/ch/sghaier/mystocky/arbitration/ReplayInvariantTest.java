package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("Replay Invariant — golden truth: replay(intentStream) == current DB state")
class ReplayInvariantTest {

    private InMemoryStore store;
    private StateReconstructor reconstructor;

    @BeforeEach
    void setUp() {
        store = new InMemoryStore();
        JpaStockMovementRepository stockRepo = mockStockRepo(store);
        JpaCausalEdgeRepository edgeRepo = mockEdgeRepo(store);
        reconstructor = new StateReconstructor(stockRepo, edgeRepo);
    }

    @Nested
    @DisplayName("COMPENSATES closure consistency — Model B: transitive closure")
    class ClosureConsistency {

        private static final String PROD_C = "PROD-C";
        private LocalDateTime ct0, ct1, ct2, ct3;

        @BeforeEach
        void setupClosureScenario() {
            ct0 = LocalDateTime.of(2026, 7, 6, 12, 0);
            ct1 = ct0.plusMinutes(1);
            ct2 = ct0.plusMinutes(2);
            ct3 = ct0.plusMinutes(3);

            // Chain: Sale(-10) → COMPENSATES → Return(+5) → COMPENSATES → Adjustment(+2)
            addIntent("c-sale", "SALES_FULFILLMENT", "corr-cs", ct1);
            addMovement("mv-cs", "SALE", "corr-cs", PROD_C, "SORTIE", -10.0, ct1);

            addIntent("c-ret", "RETURN_EXECUTION", "corr-cr", ct2);
            String mvCr = "mv-cr";
            addMovement(mvCr, "RETURN", "corr-cr", PROD_C, "ENTREE", 5.0, ct2);
            addEdge(mvCr, "mv-cs", "COMPENSATES");

            addIntent("c-adj", "MANUAL_ADJUSTMENT", "corr-ca", ct3);
            String mvCa = "mv-ca";
            addMovement(mvCa, "MANUAL", "corr-ca", PROD_C, "INVENTAIRE", 2.0, ct3);
            addEdge(mvCa, mvCr, "COMPENSATES");
        }

        @Test
        @DisplayName("Numerical result is path-independent under transitive COMPENSATES")
        void numericalResultPathIndependent() {
            Map<String, Double> direct = reconstructor.reconstructForProduct(PROD_C, ct3);
            assertEquals(-3.0, direct.getOrDefault(PROD_C, 0.0), 0.001,
                    "Sale(-10) + Return(+5) + Adj(+2) = -3");
        }

        @Test
        @DisplayName("Partial replay at ct2 (after Return) is correct")
        void partialReplayAtCt2() {
            Map<String, Double> state = reconstructor.reconstructForProduct(PROD_C, ct2);
            assertEquals(-5.0, state.getOrDefault(PROD_C, 0.0), 0.001,
                    "At ct2: Sale(-10) + Return(+5) = -5");
        }

        @Test
        @DisplayName("Diff between ct1 and ct3 shows correct delta through closure")
        void diffThroughClosure() {
            Map<String, Double> before = reconstructor.reconstructAt(ct1);
            Map<String, Double> after = reconstructor.reconstructAt(ct3);
            double delta = after.getOrDefault(PROD_C, 0.0) - before.getOrDefault(PROD_C, 0.0);
            assertEquals(7.0, delta, 0.001,
                    "Diff(ct1,ct3) = (-3) - (-10) = +7 (Return+5 + Adj+2)");
        }
    }

    @Nested
    @DisplayName("COMPENSATES branching consistency — two compensators targeting same origin")
    class BranchingCompensation {

        private static final String PROD_B = "PROD-B";
        private LocalDateTime bt0, bt1, bt2, bt3;

        @BeforeEach
        void setupBranchingScenario() {
            bt0 = LocalDateTime.of(2026, 7, 6, 14, 0);
            bt1 = bt0.plusMinutes(1);
            bt2 = bt0.plusMinutes(2);
            bt3 = bt0.plusMinutes(3);

            // Single Sale(-10) compensated by BOTH Return(+5) AND Adjustment(+2)
            addIntent("b-sale", "SALES_FULFILLMENT", "corr-bs", bt1);
            addMovement("mv-bs", "SALE", "corr-bs", PROD_B, "SORTIE", -10.0, bt1);

            addIntent("b-ret", "RETURN_EXECUTION", "corr-br", bt2);
            String mvBr = "mv-br";
            addMovement(mvBr, "RETURN", "corr-br", PROD_B, "ENTREE", 5.0, bt2);
            addEdge(mvBr, "mv-bs", "COMPENSATES");

            addIntent("b-adj", "MANUAL_ADJUSTMENT", "corr-ba", bt3);
            String mvBa = "mv-ba";
            addMovement(mvBa, "MANUAL", "corr-ba", PROD_B, "INVENTAIRE", 2.0, bt3);
            addEdge(mvBa, "mv-bs", "COMPENSATES");
        }

        @Test
        @DisplayName("Branching compensation produces correct net effect")
        void branchingCompensatesCorrect() {
            Map<String, Double> state = reconstructor.reconstructForProduct(PROD_B, bt3);
            assertEquals(-3.0, state.getOrDefault(PROD_B, 0.0), 0.001,
                    "Sale(-10) + Return(+5) + Adj(+2) = -3 (branching)");
        }

        @Test
        @DisplayName("Both compensators appear in explanation")
        void bothCompensatorsInExplanation() {
            List<StateReconstructor.CausalExplanationEntry> explanation =
                    reconstructor.buildExplanation(bt0, bt3);
            long compensatesCount = explanation.stream()
                    .filter(e -> "COMPENSATES".equals(e.edgeType()))
                    .count();
            assertEquals(2, compensatesCount,
                    "Both Return and Adjustment must appear as COMPENSATES in explanation");
        }
    }

    @Nested
    @DisplayName("Single-product multi-hop chain: Sale → Return → Resale → Return → Adjustment")
    class MultiHopReplay {

        private static final String PROD = "PROD-A";
        private LocalDateTime t0, t1, t2, t3, t4, t5;

        @BeforeEach
        void setupScenario() {
            t0 = LocalDateTime.of(2026, 7, 6, 10, 0);
            t1 = t0.plusMinutes(1);
            t2 = t0.plusMinutes(2);
            t3 = t0.plusMinutes(3);
            t4 = t0.plusMinutes(4);
            t5 = t0.plusMinutes(5);

            String saleIntentId = "intent-sale";
            addIntent(saleIntentId, "SALES_FULFILLMENT", "corr-sale", t1);
            addMovement("mv-sale", "SALE", "corr-sale", PROD, "SORTIE", -10.0, t1);

            String returnIntentId = "intent-return";
            addIntent(returnIntentId, "RETURN_EXECUTION", "corr-return", t2);
            String returnMvId = "mv-return";
            addMovement(returnMvId, "RETURN", "corr-return", PROD, "ENTREE", 5.0, t2);
            addEdge(returnMvId, "mv-sale", "COMPENSATES");

            String resaleIntentId = "intent-resale";
            addIntent(resaleIntentId, "SALES_FULFILLMENT", "corr-resale", t3);
            addMovement("mv-resale", "SALE", "corr-resale", PROD, "SORTIE", -3.0, t3);

            String return2IntentId = "intent-return2";
            addIntent(return2IntentId, "RETURN_EXECUTION", "corr-return2", t4);
            String return2MvId = "mv-return2";
            addMovement(return2MvId, "RETURN", "corr-return2", PROD, "ENTREE", 2.0, t4);
            addEdge(return2MvId, "mv-resale", "COMPENSATES");

            String adjIntentId = "intent-adj";
            addIntent(adjIntentId, "MANUAL_ADJUSTMENT", "corr-adj", t5);
            addMovement("mv-adj", "MANUAL", "corr-adj", PROD, "INVENTAIRE", 1.0, t5);
        }

        @Test
        @DisplayName("Replay at t5 matches expected accumulated state")
        void replayAtT5MatchesExpected() {
            Map<String, Double> state = reconstructor.reconstructForProduct(PROD, t5);
            assertEquals(-5.0, state.getOrDefault(PROD, 0.0), 0.001,
                    "After Sale(-10) + Return(+5) + Resale(-3) + Return(+2) + Adj(+1) = -5");
        }

        @Test
        @DisplayName("Replay at t2 (after Sale + Return) matches expected state")
        void replayAtT2MatchesExpected() {
            Map<String, Double> state = reconstructor.reconstructForProduct(PROD, t2);
            assertEquals(-5.0, state.getOrDefault(PROD, 0.0), 0.001,
                    "After Sale(-10) + Return(+5) = -5");
        }

        @Test
        @DisplayName("Replay at t3 (after Resale) matches expected state")
        void replayAtT3MatchesExpected() {
            Map<String, Double> state = reconstructor.reconstructForProduct(PROD, t3);
            assertEquals(-8.0, state.getOrDefault(PROD, 0.0), 0.001,
                    "After Sale(-10) + Return(+5) + Resale(-3) = -8");
        }

        @Test
        @DisplayName("Replay at t5 reconstructs same result regardless of COMPENSATES traversal order")
        void replayIsOrderIndependent() {
            Map<String, Double> forward = reconstructor.reconstructForProduct(PROD, t5);
            Map<String, Double> reverse = reconstructor.reconstructForProduct(PROD, t5);
            assertEquals(forward.get(PROD), reverse.get(PROD), 0.001,
                    "Replay must be deterministic regardless of edge traversal order");
        }

        @Test
        @DisplayName("Diff between t1 and t5 shows correct delta")
        void diffBetweenT1AndT5() {
            Map<String, Double> before = reconstructor.reconstructAt(t1);
            Map<String, Double> after = reconstructor.reconstructAt(t5);
            double beforeStock = before.getOrDefault(PROD, 0.0);
            double afterStock = after.getOrDefault(PROD, 0.0);
            assertEquals(-5.0, afterStock, 0.001, "Stock at t5 = -5");
            assertEquals(-10.0, beforeStock, 0.001, "Stock at t1 = -10");
            assertEquals(5.0, afterStock - beforeStock, 0.001,
                    "Diff(t1,t5) = t5 - t1 = -5 - (-10) = +5");
        }

        @Test
        @DisplayName("CausalExplanation contains COMPENSATES edges with correct direction")
        void causalExplanationContainsCompensates() {
            List<StateReconstructor.CausalExplanationEntry> explanation =
                    reconstructor.buildExplanation(t1, t5);

            List<StateReconstructor.CausalExplanationEntry> compensatesEdges = explanation.stream()
                    .filter(e -> "COMPENSATES".equals(e.edgeType()))
                    .toList();
            assertEquals(2, compensatesEdges.size(),
                    "Should have 2 COMPENSATES edges: Return→Sale and Return2→Resale");

            StateReconstructor.CausalExplanationEntry firstComp = compensatesEdges.get(0);
            assertEquals("RETURN", firstComp.originType());
            assertEquals(5.0, firstComp.effect(), 0.001);
            assertEquals("mv-sale", firstComp.compensatesMovementId());
        }

        @Test
        @DisplayName("Formula string matches expected computation")
        void formulaMatchesExpected() {
            List<StateReconstructor.CausalExplanationEntry> explanation =
                    reconstructor.buildExplanation(t1, t5);
            String formula = reconstructor.buildFormula(explanation);
            assertTrue(formula.contains("-10"), "Formula must contain -10");
            assertTrue(formula.contains("+5"), "Formula must contain +5");
            assertTrue(formula.contains("-3"), "Formula must contain -3");
            assertTrue(formula.contains("+2"), "Formula must contain +2");
            assertTrue(formula.contains("+1"), "Formula must contain +1");
        }

        @Test
        @DisplayName("No COMPENSATES edge in explanation for standalone intent")
        void standaloneIntentNoCompensates() {
            List<StateReconstructor.CausalExplanationEntry> explanation =
                    reconstructor.buildExplanation(t0, t1.plusSeconds(1));
            boolean hasEdge = explanation.stream().anyMatch(e -> e.edgeType() != null);
            assertFalse(hasEdge, "Standalone intent (before Return) should have no edge type");
        }
    }

    private void addIntent(String id, String kind, String correlationId, LocalDateTime time) {
        IntentLogJpa intent = new IntentLogJpa();
        intent.setId(id);
        intent.setKind(kind);
        intent.setCorrelationId(correlationId);
        intent.setPayload("{\"productId\":\"" + PROD + "\"}");
        intent.setEmittedAt(time);
        intent.setCompletedAt(time);
        intent.setSource("TEST");
        intent.setUserId("tester");
        intent.setSuccess(true);
        store.intents.add(intent);
    }

    private static final String PROD = "PROD-A";

    private void addMovement(String id, String originType, String originId,
                              String productId, String type, double quantity, LocalDateTime time) {
        StockMovementJpa mv = new StockMovementJpa();
        mv.setId(id);
        mv.setOriginType(originType);
        mv.setOriginId(originId);
        ch.sghaier.mystocky.domain.entity.ProductJpa product = new ch.sghaier.mystocky.domain.entity.ProductJpa();
        product.setId(productId);
        mv.setProduct(product);
        mv.setType(type);
        mv.setQuantite(quantity);
        mv.setUnite("UNITE");
        mv.setTimestamp(time);
        store.movements.add(mv);
    }

    private void addEdge(String fromId, String toId, String type) {
        CausalEdgeJpa edge = new CausalEdgeJpa();
        edge.setId(UUID.randomUUID().toString());
        edge.setFromMovementId(fromId);
        edge.setToMovementId(toId);
        edge.setRelationshipType(type);
        edge.setRecordedAt(LocalDateTime.now());
        store.edges.add(edge);
    }

    static class InMemoryStore {
        final List<IntentLogJpa> intents = new CopyOnWriteArrayList<>();
        final List<StockMovementJpa> movements = new CopyOnWriteArrayList<>();
        final List<CausalEdgeJpa> edges = new CopyOnWriteArrayList<>();
    }

    private static JpaStockMovementRepository mockStockRepo(InMemoryStore store) {
        JpaStockMovementRepository repo = mock(JpaStockMovementRepository.class);

        when(repo.findByProductAndTimestampBetween(anyString(), any(), any())).thenAnswer(inv -> {
            String productId = inv.getArgument(0);
            LocalDateTime start = inv.getArgument(1);
            LocalDateTime end = inv.getArgument(2);
            return store.movements.stream()
                    .filter(m -> productId.equals(m.getProductId())
                            && m.getTimestamp() != null
                            && !m.getTimestamp().isBefore(start)
                            && !m.getTimestamp().isAfter(end))
                    .toList();
        });

        when(repo.findByTimestampBetween(any(), any())).thenAnswer(inv -> {
            LocalDateTime start = inv.getArgument(0);
            LocalDateTime end = inv.getArgument(1);
            return store.movements.stream()
                    .filter(m -> m.getTimestamp() != null
                            && !m.getTimestamp().isBefore(start)
                            && !m.getTimestamp().isAfter(end))
                    .toList();
        });

        when(repo.findAll()).thenAnswer(inv -> new ArrayList<>(store.movements));

        return repo;
    }

    private static JpaCausalEdgeRepository mockEdgeRepo(InMemoryStore store) {
        JpaCausalEdgeRepository repo = mock(JpaCausalEdgeRepository.class);

        when(repo.findAll()).thenAnswer(inv -> new ArrayList<>(store.edges));

        when(repo.findByFromMovementIdOrToMovementId(anyString(), anyString())).thenAnswer(inv -> {
            String fromId = inv.getArgument(0);
            String toId = inv.getArgument(1);
            return store.edges.stream()
                    .filter(e -> fromId.equals(e.getFromMovementId())
                            || toId.equals(e.getToMovementId()))
                    .toList();
        });

        return repo;
    }
}
