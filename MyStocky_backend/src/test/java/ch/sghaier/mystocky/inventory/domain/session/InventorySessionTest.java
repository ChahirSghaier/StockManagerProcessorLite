package ch.sghaier.mystocky.inventory.domain.session;

import ch.sghaier.mystocky.inventory.domain.session.exception.EmptyInventorySessionException;
import ch.sghaier.mystocky.inventory.domain.session.exception.InvalidSessionStateException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class InventorySessionTest {

    private InventorySession session;

    @BeforeEach
    void setUp() {
        session = new InventorySession(
            InventorySessionId.generate(), "INV-001",
            InventoryScope.FULL, null, "test-user", null);
    }

    @Nested
    class Invariants {

        // IS-R3: DRAFT→OPEN→COUNTING→REVIEW→APPROVED/CANCELLED
        @Test
        void fullLifecycle_draftToApproved() {
            session.open();
            assertEquals(InventorySessionStatus.OPEN, session.getStatus());
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            assertEquals(InventorySessionStatus.COUNTING, session.getStatus());
            session.submit();
            assertEquals(InventorySessionStatus.REVIEW, session.getStatus());
            session.approve();
            assertEquals(InventorySessionStatus.APPROVED, session.getStatus());
        }

        // IS-R6: FULL scope has null scopeLocationCode
        @Test
        void fullScope_hasNullLocationCode() {
            assertEquals(InventoryScope.FULL, session.getScope());
            assertNull(session.getScopeLocationCode());
        }

        // IS-R6: LOCATION scope captures locationCode
        @Test
        void locationScope_hasLocationCode() {
            InventorySession locSession = new InventorySession(
                InventorySessionId.generate(), "INV-002",
                InventoryScope.LOCATION, "LOC-A", "test-user", null);
            assertEquals(InventoryScope.LOCATION, locSession.getScope());
            assertEquals("LOC-A", locSession.getScopeLocationCode());
        }

        // IS-R13: lines are uniquely identified by (productId, locationCode, unit)
        @Test
        void addLine_sameProductDifferentLocation_createsSeparateLines() {
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.addLine("prod-1", "LOC-B", "piece", BigDecimal.valueOf(5));
            assertEquals(2, session.getLines().size());
            assertEquals(BigDecimal.valueOf(15), session.getTotalExpected());
        }

        // IS-R13: lines with same productId + locationCode + unit are both added
        @Test
        void addLine_sameProductSameLocationDifferentUnit_createsSeparateLines() {
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.addLine("prod-1", "LOC-A", "kg", BigDecimal.valueOf(20));
            assertEquals(2, session.getLines().size());
            assertEquals(BigDecimal.valueOf(30), session.getTotalExpected());
        }

        // IS-R4: expectedQuantity is immutable after creation
        @Test
        void expectedQuantity_isImmutable() {
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            InventorySessionLine line = session.getLines().get(0);
            assertEquals(BigDecimal.TEN, line.getExpectedQuantity());
            // No setter exists — field is final
        }

        // IS-R8: line cannot exist without a session
        @Test
        void line_requiresSessionAtConstruction() {
            assertThrows(NullPointerException.class, () ->
                new InventorySessionLine(null, "prod-1", "LOC-A", "piece", BigDecimal.TEN));
        }

        // IS-R10: approve on empty session throws EmptyInventorySessionException
        @Test
        void emptySession_cannotBeApproved() {
            InventorySession empty = InventorySession.reconstruct(
                session.getId(), session.getSessionNumber(),
                InventorySessionStatus.REVIEW, session.getScope(),
                null, session.getCreatedBy(),
                java.time.LocalDateTime.now(), null, null, null, null,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                null, java.util.Collections.emptyList(),
                java.time.LocalDateTime.now(), java.time.LocalDateTime.now());
            assertThrows(EmptyInventorySessionException.class, () -> empty.approve());
        }

        // IS-R12: REVIEW state is write-frozen — no new lines
        @Test
        void reviewState_isWriteFrozen() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.submit();
            assertThrows(InvalidSessionStateException.class,
                () -> session.addLine("prod-2", "LOC-A", "piece", BigDecimal.ONE));
        }

        // IS-R12: CANCELLED state is write-frozen
        @Test
        void cancelledState_isWriteFrozen() {
            session.cancel(null);
            assertThrows(InvalidSessionStateException.class,
                () -> session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN));
        }

        // IS-R12: APPROVED state is write-frozen
        @Test
        void approvedState_isWriteFrozen() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.submit();
            session.approve();
            assertThrows(InvalidSessionStateException.class,
                () -> session.addLine("prod-2", "LOC-A", "piece", BigDecimal.ONE));
        }
    }

    @Nested
    class Lifecycle {

        @Test
        void draft_hasCorrectInitialState() {
            assertEquals(InventorySessionStatus.DRAFT, session.getStatus());
            assertNull(session.getStartedAt());
            assertNull(session.getCompletedAt());
            assertNull(session.getApprovedAt());
            assertNull(session.getCancelledAt());
            assertEquals(BigDecimal.ZERO, session.getTotalExpected());
            assertEquals(BigDecimal.ZERO, session.getTotalCounted());
            assertEquals(BigDecimal.ZERO, session.getTotalDifference());
            assertTrue(session.getLines().isEmpty());
        }

        @Test
        void draft_canTransitionToOpen() {
            session.open();
            assertEquals(InventorySessionStatus.OPEN, session.getStatus());
            assertNotNull(session.getStartedAt());
        }

        @Test
        void draft_canTransitionToCancelled() {
            session.cancel(null);
            assertEquals(InventorySessionStatus.CANCELLED, session.getStatus());
            assertNotNull(session.getCancelledAt());
        }

        @Test
        void open_cannotTransitionToDraft() {
            session.open();
            assertThrows(InvalidSessionStateException.class, () -> session.open());
        }

        @Test
        void open_canTransitionToCountingViaRecordCount() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            assertEquals(InventorySessionStatus.COUNTING, session.getStatus());
        }

        @Test
        void open_canTransitionToCancelled() {
            session.open();
            session.cancel("cancel reason");
            assertEquals(InventorySessionStatus.CANCELLED, session.getStatus());
        }

        @Test
        void counting_cannotSubmitIfNotAllCounted() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.addLine("prod-2", "LOC-A", "piece", BigDecimal.valueOf(5));
            InventorySessionLine line = session.getLines().get(0);
            session.recordCount(line.getId(), BigDecimal.valueOf(8), null, "counter");
            assertThrows(InvalidSessionStateException.class, () -> session.submit());
        }

        @Test
        void counting_submitTransitionsToReview() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.submit();
            assertEquals(InventorySessionStatus.REVIEW, session.getStatus());
        }

        @Test
        void review_approveTransitionsToApproved() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.submit();
            session.approve();
            assertEquals(InventorySessionStatus.APPROVED, session.getStatus());
            assertNotNull(session.getApprovedAt());
            assertNotNull(session.getCompletedAt());
        }

        @Test
        void terminalStates_areNotModifiable() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.submit();
            session.approve();
            assertEquals(InventorySessionStatus.APPROVED, session.getStatus());
            assertThrows(InvalidSessionStateException.class,
                () -> session.addLine("prod-2", "LOC-A", "piece", BigDecimal.ONE));
        }
    }

    @Nested
    class Lines {

        @Test
        void addLine_addsToLinesAndUpdatesTotals() {
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            assertEquals(1, session.getLines().size());
            assertEquals(BigDecimal.TEN, session.getTotalExpected());
        }

        @Test
        void recordCount_updatesLineStatus() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            InventorySessionLine line = session.getLines().get(0);
            assertEquals(InventorySessionLineStatus.PENDING, line.getStatus());
            session.recordCount(line.getId(), BigDecimal.valueOf(8), null, "counter");
            assertEquals(InventorySessionLineStatus.SHORTAGE, line.getStatus());
        }

        @Test
        void recordCount_matchWhenEqual() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            InventorySessionLine line = session.getLines().get(0);
            session.recordCount(line.getId(), BigDecimal.TEN, null, "counter");
            assertEquals(InventorySessionLineStatus.MATCH, line.getStatus());
        }

        @Test
        void recordCount_overageWhenCountExceedsExpected() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            InventorySessionLine line = session.getLines().get(0);
            session.recordCount(line.getId(), BigDecimal.valueOf(12), null, "counter");
            assertEquals(InventorySessionLineStatus.OVERAGE, line.getStatus());
        }

        @Test
        void needsAdjustment_forShortage() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            InventorySessionLine line = session.getLines().get(0);
            session.recordCount(line.getId(), BigDecimal.valueOf(8), null, "counter");
            assertTrue(line.needsAdjustment());
        }

        @Test
        void needsAdjustment_falseForMatch() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            InventorySessionLine line = session.getLines().get(0);
            session.recordCount(line.getId(), BigDecimal.TEN, null, "counter");
            assertFalse(line.needsAdjustment());
        }

        @Test
        void getLinesNeedingAdjustment_returnsOnlyNonMatching() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.addLine("prod-2", "LOC-A", "piece", BigDecimal.valueOf(5));
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.recordCount(session.getLines().get(1).getId(),
                BigDecimal.valueOf(5), null, "counter");
            assertEquals(1, session.getLinesNeedingAdjustment().size());
        }

        @Test
        void recordCount_rejectsNegativeQuantity() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            InventorySessionLine line = session.getLines().get(0);
            assertThrows(IllegalArgumentException.class,
                () -> session.recordCount(line.getId(),
                    BigDecimal.valueOf(-1), null, "counter"));
        }
    }

    @Nested
    class Cancel {

        @Test
        void draft_cancelDoesNotRequireReason() {
            session.cancel(null);
            assertEquals(InventorySessionStatus.CANCELLED, session.getStatus());
        }

        @Test
        void open_cancelRequiresReason() {
            session.open();
            assertThrows(IllegalArgumentException.class, () -> session.cancel(null));
        }

        @Test
        void open_cancelWithReasonSucceeds() {
            session.open();
            session.cancel("cancel reason");
            assertEquals(InventorySessionStatus.CANCELLED, session.getStatus());
            assertEquals("cancel reason", session.getCancelReason());
        }

        @Test
        void counting_cancelRequiresReason() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            assertThrows(IllegalArgumentException.class, () -> session.cancel(null));
        }

        @Test
        void counting_cancelWithReasonSucceeds() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.cancel("cancel reason");
            assertEquals(InventorySessionStatus.CANCELLED, session.getStatus());
        }

        @Test
        void approved_cannotBeCancelled() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.submit();
            session.approve();
            assertThrows(InvalidSessionStateException.class,
                () -> session.cancel("cancel reason"));
        }

        @Test
        void review_cannotBeCancelled() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.submit();
            assertThrows(InvalidSessionStateException.class,
                () -> session.cancel("cancel reason"));
        }
    }

    @Nested
    class Totals {

        @Test
        void totalsCalculatedCorrectly() {
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.addLine("prod-2", "LOC-A", "kg", BigDecimal.valueOf(5));
            assertEquals(BigDecimal.valueOf(15), session.getTotalExpected());
        }

        @Test
        void totalsUpdateAfterCount() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.addLine("prod-2", "LOC-A", "kg", BigDecimal.valueOf(5));
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            assertEquals(BigDecimal.valueOf(8), session.getTotalCounted());
        }
    }

    @Nested
    class Reconstruct {

        @Test
        void reconstruct_restoresAggregateState() {
            session.open();
            session.addLine("prod-1", "LOC-A", "piece", BigDecimal.TEN);
            session.recordCount(session.getLines().get(0).getId(),
                BigDecimal.valueOf(8), null, "counter");
            session.submit();

            InventorySession restored = InventorySession.reconstruct(
                session.getId(), session.getSessionNumber(),
                session.getStatus(), session.getScope(),
                session.getScopeLocationCode(), session.getCreatedBy(),
                session.getStartedAt(), session.getCompletedAt(),
                session.getApprovedAt(), session.getCancelledAt(),
                session.getCancelReason(),
                session.getTotalExpected(), session.getTotalCounted(),
                session.getTotalDifference(), session.getNotes(),
                session.getLines(), session.getCreatedAt(),
                session.getUpdatedAt());

            assertEquals(session.getId(), restored.getId());
            assertEquals(session.getStatus(), restored.getStatus());
            assertEquals(session.getTotalExpected(), restored.getTotalExpected());
            assertEquals(session.getTotalCounted(), restored.getTotalCounted());
            assertEquals(session.getTotalDifference(), restored.getTotalDifference());
            assertEquals(session.getLines().size(), restored.getLines().size());
        }
    }
}
