package ch.sghaier.mystocky.arbitration;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.EffectAtResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.TracePathResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhatCausedResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhyResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhoOverruledResponse;
import ch.sghaier.mystocky.services.IntentGraphService;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CausalQueryInvariantTest {

    @Mock private JpaStockMovementRepository stockRepo;
    @Mock private JpaCausalEdgeRepository edgeRepo;
    @Mock private JpaIntentLogRepository intentRepo;

    private StateReconstructor reconstructor;
    private CausalDiffService diffService;
    private IntentGraphService graphService;
    private CausalQueryService queryService;

    private static final String PROD_A = "PROD-A";
    private LocalDateTime t0, t1, t2, t3;

    @BeforeEach
    void setUp() {
        t0 = LocalDateTime.of(2026, 7, 6, 10, 0);
        t1 = t0.plusMinutes(1);
        t2 = t0.plusMinutes(2);
        t3 = t0.plusMinutes(3);

        List<StockMovementJpa> allMovements = new ArrayList<>();
        List<CausalEdgeJpa> allEdges = new ArrayList<>();
        List<IntentLogJpa> allIntents = new ArrayList<>();

        // Sale(-10) at t1
        IntentLogJpa saleIntent = new IntentLogJpa();
        saleIntent.setId("sale-1");
        saleIntent.setKind("SALES_FULFILLMENT");
        saleIntent.setCorrelationId("corr-sale1");
        saleIntent.setEmittedAt(t1);
        saleIntent.setCompletedAt(t1);
        saleIntent.setSource("UI");
        saleIntent.setUserId("tester");
        saleIntent.setSuccess(true);
        allIntents.add(saleIntent);

        StockMovementJpa mvSale = new StockMovementJpa();
        mvSale.setId("mv-sale1");
        mvSale.setOriginType("SALE");
        mvSale.setOriginId("corr-sale1");
        mvSale.setProduct(createProduct(PROD_A));
        mvSale.setType("SORTIE");
        mvSale.setQuantite(-10.0);
        mvSale.setTimestamp(t1);
        allMovements.add(mvSale);

        // Return(+5) at t2, COMPENSATES the sale
        IntentLogJpa returnIntent = new IntentLogJpa();
        returnIntent.setId("ret-1");
        returnIntent.setKind("RETURN_EXECUTION");
        returnIntent.setCorrelationId("corr-ret1");
        returnIntent.setEmittedAt(t2);
        returnIntent.setCompletedAt(t2);
        returnIntent.setSource("UI");
        returnIntent.setUserId("tester");
        returnIntent.setSuccess(true);
        allIntents.add(returnIntent);

        StockMovementJpa mvReturn = new StockMovementJpa();
        mvReturn.setId("mv-ret1");
        mvReturn.setOriginType("RETURN");
        mvReturn.setOriginId("corr-ret1");
        mvReturn.setProduct(createProduct(PROD_A));
        mvReturn.setType("ENTREE");
        mvReturn.setQuantite(5.0);
        mvReturn.setTimestamp(t2);
        allMovements.add(mvReturn);

        CausalEdgeJpa compEdge = new CausalEdgeJpa();
        compEdge.setId("edge-comp1");
        compEdge.setFromMovementId("mv-ret1");
        compEdge.setToMovementId("mv-sale1");
        compEdge.setRelationshipType("COMPENSATES");
        allEdges.add(compEdge);

        // Override edge (simulate arbitration)
        CausalEdgeJpa overEdge = new CausalEdgeJpa();
        overEdge.setId("edge-over1");
        overEdge.setFromMovementId("mv-ret1");
        overEdge.setToMovementId("mv-sale1");
        overEdge.setRelationshipType("OVERRULES");
        allEdges.add(overEdge);

        when(stockRepo.findAll()).thenReturn(allMovements);
        when(stockRepo.findByProductAndTimestampBetween(anyString(), any(), any())).thenAnswer(inv -> {
            String pid = inv.getArgument(0);
            LocalDateTime start = inv.getArgument(1);
            LocalDateTime end = inv.getArgument(2);
            return allMovements.stream()
                    .filter(m -> pid.equals(m.getProductId())
                            && m.getTimestamp() != null
                            && !m.getTimestamp().isBefore(start)
                            && !m.getTimestamp().isAfter(end))
                    .toList();
        });
        when(edgeRepo.findAll()).thenReturn(allEdges);
        when(edgeRepo.findByRelationshipType("COMPENSATES")).thenReturn(
                allEdges.stream().filter(e -> "COMPENSATES".equals(e.getRelationshipType())).toList());
        when(edgeRepo.findByFromMovementId(anyString())).thenAnswer(inv -> {
            String fromId = inv.getArgument(0);
            return allEdges.stream().filter(e -> fromId.equals(e.getFromMovementId())).toList();
        });
        when(edgeRepo.findByToMovementId(anyString())).thenAnswer(inv -> {
            String toId = inv.getArgument(0);
            return allEdges.stream().filter(e -> toId.equals(e.getToMovementId())).toList();
        });
        when(intentRepo.findById("ret-1")).thenReturn(Optional.of(returnIntent));
        when(intentRepo.findById("sale-1")).thenReturn(Optional.of(saleIntent));
        when(intentRepo.findByCorrelationId("corr-ret1")).thenReturn(Optional.of(returnIntent));
        when(intentRepo.findByCorrelationId("corr-sale1")).thenReturn(Optional.of(saleIntent));

        when(stockRepo.findByOriginTypeAndOriginId("SALE", "corr-sale1")).thenReturn(List.of(mvSale));
        when(stockRepo.findByOriginTypeAndOriginId("RETURN", "corr-ret1")).thenReturn(List.of(mvReturn));
        when(stockRepo.findById("mv-sale1")).thenReturn(Optional.of(mvSale));
        when(stockRepo.findById("mv-ret1")).thenReturn(Optional.of(mvReturn));

        when(intentRepo.findById(anyString())).thenAnswer(inv -> {
            String id = inv.getArgument(0);
            return allIntents.stream().filter(i -> id.equals(i.getId())).findFirst();
        });

        reconstructor = new StateReconstructor(stockRepo, edgeRepo);
        diffService = new CausalDiffService(reconstructor);
        graphService = new IntentGraphService(intentRepo, stockRepo, edgeRepo);
        queryService = new CausalQueryService(reconstructor, diffService, graphService,
                intentRepo, stockRepo, edgeRepo);
    }

    private ch.sghaier.mystocky.domain.entity.ProductJpa createProduct(String id) {
        ch.sghaier.mystocky.domain.entity.ProductJpa p = new ch.sghaier.mystocky.domain.entity.ProductJpa();
        p.setId(id);
        return p;
    }

    @Nested
    @DisplayName("Query Stability Invariant: same query + same state = identical response")
    class QueryStability {

        @Test
        @DisplayName("WHY query is deterministic across repeated calls")
        void whyIsDeterministic() {
            WhyResponse first = queryService.why(PROD_A, t0, t3);
            WhyResponse second = queryService.why(PROD_A, t0, t3);
            assertEquals(first.delta(), second.delta(), "WHY results must be identical across repeated calls");
            assertEquals(first.snapshotBefore(), second.snapshotBefore());
            assertEquals(first.snapshotAfter(), second.snapshotAfter());
        }

        @Test
        @DisplayName("EFFECT_AT query is deterministic across repeated calls")
        void effectAtIsDeterministic() {
            EffectAtResponse first = queryService.effectAt(PROD_A, t3);
            EffectAtResponse second = queryService.effectAt(PROD_A, t3);
            assertEquals(first.stockState(), second.stockState(), 0.001);
            assertEquals(first.appliedIntents().size(), second.appliedIntents().size());
        }
    }

    @Nested
    @DisplayName("WHY query")
    class WhyQuery {

        @Test
        @DisplayName("WHY returns delta between two timepoints with explanation")
        void whyReturnsDeltaWithExplanation() {
            WhyResponse resp = queryService.why(PROD_A, t0, t3);
            assertEquals("WHY", resp.query());
            assertEquals(-5.0, resp.delta().getOrDefault(PROD_A, 0.0), 0.001,
                    "Sale(-10) + Return(+5) = -5");
            assertFalse(resp.causalExplanation().isEmpty(), "Must include causal explanation");
        }

        @Test
        @DisplayName("WHY with no productId returns all deltas")
        void whyWithoutProductReturnsAll() {
            WhyResponse resp = queryService.why(null, t0, t3);
            assertFalse(resp.delta().isEmpty(), "Should return delta for PROD-A");
        }
    }

    @Nested
    @DisplayName("WHAT_CAUSED query")
    class WhatCausedQuery {

        @Test
        @DisplayName("WHAT_CAUSED returns root intents for a stock decrease")
        void whatCausedReturnsRootIntents() {
            WhatCausedResponse resp = queryService.whatCaused(PROD_A, "DECREASE", t1);
            assertEquals("WHAT_CAUSED", resp.query());
            assertEquals(PROD_A, resp.productId());
            assertEquals(-10.0, resp.deltaAtEvent(), 0.001);
        }

        @Test
        @DisplayName("WHAT_CAUSED returns termination reason")
        void whatCausedHasTerminationReason() {
            WhatCausedResponse resp = queryService.whatCaused(PROD_A, "DECREASE", t1);
            assertNotNull(resp.terminationReason());
        }
    }

    @Nested
    @DisplayName("WHO_OVERRULED query")
    class WhoOverruledQuery {

        @Test
        @DisplayName("WHO_OVERRULED returns competing intents for an overridden intent")
        void whoOverruledReturnsCompeting() {
            WhoOverruledResponse resp = queryService.whoOverruled("sale-1");
            assertEquals("WHO_OVERRULED", resp.query());
            assertFalse(resp.competingIntents().isEmpty(), "Should find OVERRULES edges");
        }

        @Test
        @DisplayName("WHO_OVERRULED for unknown intent returns NOT_FOUND")
        void whoOverruledUnknownIntent() {
            WhoOverruledResponse resp = queryService.whoOverruled("unknown-id");
            assertEquals("NOT_FOUND", resp.targetIntentKind());
        }
    }

    @Nested
    @DisplayName("EFFECT_AT query")
    class EffectAtQuery {

        @Test
        @DisplayName("EFFECT_AT returns correct stock state at a timepoint")
        void effectAtReturnsCorrectState() {
            EffectAtResponse resp = queryService.effectAt(PROD_A, t3);
            assertEquals("EFFECT_AT", resp.query());
            assertEquals(-5.0, resp.stockState(), 0.001,
                    "Stock at t3 = Sale(-10) + Return(+5) = -5");
        }

        @Test
        @DisplayName("EFFECT_AT lists applied intents")
        void effectAtListsIntents() {
            EffectAtResponse resp = queryService.effectAt(PROD_A, t3);
            assertFalse(resp.appliedIntents().isEmpty(), "Should list applied intents");
            assertTrue(resp.appliedIntents().stream().anyMatch(a -> "SALES_FULFILLMENT".equals(a.intentKind())));
            assertTrue(resp.appliedIntents().stream().anyMatch(a -> "RETURN_EXECUTION".equals(a.intentKind())));
        }

        @Test
        @DisplayName("EFFECT_AT at t0 shows zero stock")
        void effectAtBeforeAnyMovements() {
            EffectAtResponse resp = queryService.effectAt(PROD_A, t0);
            assertEquals(0.0, resp.stockState(), 0.001);
        }
    }
}
