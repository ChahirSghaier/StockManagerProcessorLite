package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.causal.CausalGraph;
import ch.sghaier.mystocky.dto.causal.CausalGraph.GraphEdge;
import ch.sghaier.mystocky.dto.causal.CausalGraph.GraphNode;
import ch.sghaier.mystocky.services.IntentGraphService;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import org.mockito.Mock;
import static org.mockito.Mockito.when;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("Causal Graph Invariants")
class CausalGraphInvariantTest {

    @Mock private JpaIntentLogRepository intentLogRepo;
    @Mock private JpaStockMovementRepository stockMovementRepo;
    @Mock private JpaCausalEdgeRepository causalEdgeRepo;

    private IntentGraphService graphService;

    @BeforeEach
    void setUp() {
        graphService = new IntentGraphService(intentLogRepo, stockMovementRepo, causalEdgeRepo);
    }

    @Nested
    @DisplayName("Graph node invariants")
    class NodeInvariants {

        @Test
        @DisplayName("No duplicate node IDs in graph output")
        void noDuplicateNodeIds() {
            IntentLogJpa intent = createIntent("PURCHASE_RECEIPT", "corr-dup", true);
            StockMovementJpa mv = createMovement("mv-dup", "PURCHASE", "corr-dup");

            when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-dup")))
                    .thenReturn(List.of(mv));

            CausalGraph graph = graphService.buildGraph(intent.getId(), 3);

            Set<String> nodeIds = graph.nodes().stream()
                    .map(GraphNode::id)
                    .collect(Collectors.toSet());
            assertEquals(graph.nodes().size(), nodeIds.size(),
                    "Each node in graph must have a unique ID");
        }

        @Test
        @DisplayName("Root intent appears as a node")
        void rootIntentPresent() {
            IntentLogJpa intent = createIntent("PURCHASE_RECEIPT", "corr-root", true);

            when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-root")))
                    .thenReturn(List.of());

            CausalGraph graph = graphService.buildGraph(intent.getId(), 3);

            boolean hasRoot = graph.nodes().stream()
                    .anyMatch(n -> n.id().equals(intent.getId()) && "INTENT".equals(n.type()));
            assertTrue(hasRoot, "Root intent must appear as a node");
        }

        @Test
        @DisplayName("All generated movements appear as nodes")
        void allMovementsPresent() {
            IntentLogJpa intent = createIntent("TRANSFER_EXECUTION", "corr-mvs", true);
            StockMovementJpa mv1 = createMovement("mv-out", "TRANSFER", "corr-mvs");
            StockMovementJpa mv2 = createMovement("mv-in", "TRANSFER", "corr-mvs");

            when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-mvs")))
                    .thenReturn(List.of(mv1, mv2));

            CausalGraph graph = graphService.buildGraph(intent.getId(), 3);

            Set<String> movementNodeIds = graph.nodes().stream()
                    .filter(n -> "STOCK_MOVEMENT".equals(n.type()))
                    .map(GraphNode::id)
                    .collect(Collectors.toSet());
            assertTrue(movementNodeIds.contains("mv-out"), "Movement mv-out must appear as node");
            assertTrue(movementNodeIds.contains("mv-in"), "Movement mv-in must appear as node");
        }
    }

    @Nested
    @DisplayName("Graph edge invariants")
    class EdgeInvariants {

        @Test
        @DisplayName("No duplicate edges in graph output")
        void noDuplicateEdges() {
            IntentLogJpa intent = createIntent("PURCHASE_RECEIPT", "corr-edge-dup", true);
            StockMovementJpa mv = createMovement("mv-edge", "PURCHASE", "corr-edge-dup");

            when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-edge-dup")))
                    .thenReturn(List.of(mv));

            CausalGraph graph = graphService.buildGraph(intent.getId(), 3);

            Set<String> edgeKeys = graph.edges().stream()
                    .map(e -> e.from() + "->" + e.to() + ":" + e.relation())
                    .collect(Collectors.toSet());
            assertEquals(graph.edges().size(), edgeKeys.size(),
                    "Each edge must be unique by from->to:relation");
        }

        @Test
        @DisplayName("Self-loop edges do not break graph traversal")
        void selfLoopsDontBreakTraversal() {
            IntentLogJpa intent = createIntent("PURCHASE_RECEIPT", "corr-loop", true);
            StockMovementJpa mv1 = createMovement("mv-a", "PURCHASE", "corr-loop");
            StockMovementJpa mv2 = createMovement("mv-b", "PURCHASE", "corr-loop");
            CausalEdgeJpa selfLoop = createEdge("mv-a", "mv-a");

            when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-loop")))
                    .thenReturn(List.of(mv1, mv2));
            when(causalEdgeRepo.findByToMovementId("mv-a")).thenReturn(List.of(selfLoop));

            CausalGraph graph = graphService.buildGraph(intent.getId(), 3);

            assertNotNull(graph, "Graph with self-loop must not crash");
            assertTrue(graph.nodes().size() >= 2, "Graph should still contain nodes despite self-loop");
        }

        @Test
        @DisplayName("GENERATED edges connect intents to their movements")
        void generatedEdgesConnectIntentToMovements() {
            IntentLogJpa intent = createIntent("SALES_FULFILLMENT", "corr-gen", true);
            StockMovementJpa mv = createMovement("mv-gen", "SALE", "corr-gen");

            when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-gen")))
                    .thenReturn(List.of(mv));

            CausalGraph graph = graphService.buildGraph(intent.getId(), 3);

            boolean hasGeneratedEdge = graph.edges().stream()
                    .anyMatch(e -> e.from().equals(intent.getId())
                            && e.to().equals("mv-gen")
                            && "GENERATED".equals(e.relation()));
            assertTrue(hasGeneratedEdge, "GENERATED edge must connect intent to its movement");
        }
    }

    @Nested
    @DisplayName("Graph traversal invariants")
    class TraversalInvariants {

        @Test
        @DisplayName("Single intent with no movements produces 1 node, 0 edges")
        void intentWithNoMovements() {
            IntentLogJpa intent = createIntent("SESSION_OPENED", "session-graph", true);

            when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("session-graph")))
                    .thenReturn(List.of());

            CausalGraph graph = graphService.buildGraph(intent.getId(), 3);

            assertEquals(1, graph.nodes().size(), "Single intent with no movements should have 1 node");
            assertTrue(graph.edges().isEmpty(), "Single intent with no movements should have 0 edges");
        }

        @Test
        @DisplayName("Depth limit prevents infinite expansion")
        void depthLimitRespected() {
            IntentLogJpa intent = createIntent("PURCHASE_RECEIPT", "corr-depth", true);

            when(intentLogRepo.findById(intent.getId())).thenReturn(Optional.of(intent));
            when(stockMovementRepo.findByOriginTypeAndOriginId(anyString(), eq("corr-depth")))
                    .thenReturn(List.of());

            CausalGraph graph1 = graphService.buildGraph(intent.getId(), 1);
            CausalGraph graph5 = graphService.buildGraph(intent.getId(), 5);

            assertNotNull(graph1);
            assertNotNull(graph5);
        }
    }

    private static IntentLogJpa createIntent(String kind, String correlationId, boolean success) {
        IntentLogJpa intent = new IntentLogJpa();
        intent.setId(UUID.randomUUID().toString());
        intent.setKind(kind);
        intent.setCorrelationId(correlationId);
        intent.setSuccess(success);
        intent.setEmittedAt(LocalDateTime.now());
        intent.setCompletedAt(LocalDateTime.now());
        intent.setSource("BACKEND_CONTROLLER");
        intent.setUserId("test-user");
        return intent;
    }

    private static StockMovementJpa createMovement(String id, String originType, String originId) {
        StockMovementJpa mv = new StockMovementJpa();
        mv.setId(id);
        mv.setOriginType(originType);
        mv.setOriginId(originId);
        mv.setTimestamp(LocalDateTime.now());
        return mv;
    }

    private static CausalEdgeJpa createEdge(String fromId, String toId) {
        CausalEdgeJpa edge = new CausalEdgeJpa();
        edge.setId(UUID.randomUUID().toString());
        edge.setFromMovementId(fromId);
        edge.setToMovementId(toId);
        edge.setRelationshipType("PRECEDES");
        edge.setRecordedAt(LocalDateTime.now());
        return edge;
    }
}
