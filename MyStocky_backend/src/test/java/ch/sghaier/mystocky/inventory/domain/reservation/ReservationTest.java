package ch.sghaier.mystocky.inventory.domain.reservation;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class ReservationTest {

    @Test
    void create_hasCorrectInitialState() {
        Reservation r = new Reservation(
            ReservationId.generate(), "prod-1", "piece", "WH-01",
            10.0, Instant.now().plusSeconds(3600), "ORDER", "ord-001");

        assertEquals(ReservationStatus.ACTIVE, r.status());
        assertTrue(r.isActive());
        assertEquals("prod-1", r.productId());
        assertEquals("piece", r.unit());
        assertEquals("WH-01", r.locationCode());
        assertEquals(10.0, r.quantity());
        assertNotNull(r.createdAt());
        assertNotNull(r.id());
    }

    @Test
    void create_nullExpiresAt_allowed() {
        Reservation r = new Reservation(
            ReservationId.generate(), "prod-1", "piece", "WH-01",
            5.0, null, "SYSTEM", null);

        assertEquals(ReservationStatus.ACTIVE, r.status());
        assertNull(r.expiresAt());
    }

    @Nested
    class Lifecycle {
        private Reservation r = new Reservation(
            ReservationId.generate(), "prod-1", "piece", "WH-01",
            10.0, Instant.now().plusSeconds(3600), "ORDER", "ord-001");

        @Test
        void active_canTransitionToConsumed() {
            r.consume();
            assertEquals(ReservationStatus.CONSUMED, r.status());
            assertFalse(r.isActive());
        }

        @Test
        void active_canTransitionToCancelled() {
            r.cancel();
            assertEquals(ReservationStatus.CANCELLED, r.status());
            assertFalse(r.isActive());
        }

        @Test
        void active_canTransitionToExpired() {
            r.expire();
            assertEquals(ReservationStatus.EXPIRED, r.status());
            assertFalse(r.isActive());
        }

        @Test
        void consumed_cannotTransitionAgain() {
            r.consume();
            assertThrows(IllegalStateException.class, () -> r.consume());
            assertThrows(IllegalStateException.class, () -> r.cancel());
            assertThrows(IllegalStateException.class, () -> r.expire());
        }

        @Test
        void cancelled_cannotTransitionAgain() {
            r.cancel();
            assertThrows(IllegalStateException.class, () -> r.consume());
            assertThrows(IllegalStateException.class, () -> r.cancel());
            assertThrows(IllegalStateException.class, () -> r.expire());
        }

        @Test
        void expired_cannotTransitionAgain() {
            r.expire();
            assertThrows(IllegalStateException.class, () -> r.consume());
            assertThrows(IllegalStateException.class, () -> r.cancel());
            assertThrows(IllegalStateException.class, () -> r.expire());
        }
    }

    @Nested
    class Reconstruct {
        @Test
        void reconstruct_restoresAggregateState() {
            Reservation r = new Reservation(
                ReservationId.generate(), "prod-1", "piece", "WH-01",
                10.0, Instant.now().plusSeconds(3600), "ORDER", "ord-001");
            r.consume();

            Reservation restored = Reservation.reconstruct(
                r.id(), r.productId(), r.unit(), r.locationCode(),
                r.quantity(), r.status(), r.createdAt(), r.expiresAt(),
                r.contextType(), r.contextId());

            assertEquals(r.id(), restored.id());
            assertEquals(r.status(), restored.status());
            assertEquals(r.productId(), restored.productId());
            assertEquals(r.quantity(), restored.quantity());
            assertEquals(r.contextType(), restored.contextType());
            assertEquals(r.contextId(), restored.contextId());
        }
    }

    @Nested
    class Policy {
        private ReservationPolicy policy = new ReservationPolicy();

        @Test
        void validateCreate_acceptsValidReservation() {
            assertDoesNotThrow(() -> policy.validateCreate(5.0, 10.0));
        }

        @Test
        void validateCreate_rejectsZeroQuantity() {
            assertThrows(IllegalArgumentException.class,
                () -> policy.validateCreate(0, 10.0));
        }

        @Test
        void validateCreate_rejectsNegativeQuantity() {
            assertThrows(IllegalArgumentException.class,
                () -> policy.validateCreate(-1, 10.0));
        }

        @Test
        void validateCreate_rejectsNegativeAvailable() {
            assertThrows(IllegalStateException.class,
                () -> policy.validateCreate(5.0, -1.0));
        }

        @Test
        void validateCreate_rejectsQuantityExceedingAvailable() {
            IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> policy.validateCreate(15.0, 10.0));
            assertTrue(ex.getMessage().contains("Insufficient available quantity"));
        }

        @Test
        void validateCreate_acceptsQuantityEqualToAvailable() {
            assertDoesNotThrow(() -> policy.validateCreate(10.0, 10.0));
        }

        @Test
        void validateConsume_rejectsNonActive() {
            Reservation r = new Reservation(
                ReservationId.generate(), "prod-1", "piece", "WH-01",
                5.0, null, "SYSTEM", null);
            r.cancel();
            assertThrows(IllegalStateException.class,
                () -> policy.validateConsume(r));
        }

        @Test
        void validateCancel_rejectsNonActive() {
            Reservation r = new Reservation(
                ReservationId.generate(), "prod-1", "piece", "WH-01",
                5.0, null, "SYSTEM", null);
            r.consume();
            assertThrows(IllegalStateException.class,
                () -> policy.validateCancel(r));
        }
    }
}
