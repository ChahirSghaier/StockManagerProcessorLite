package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class StockLocationPolicyTest {

    private final StockLocationPolicy policy = new StockLocationPolicy();

    @Nested
    class Store {

        @Test
        void storeWithoutParent_isValid() {
            StockLocationJpa location = location("MAGASIN", LocationType.STORE, null);
            assertDoesNotThrow(() -> policy.validateForCreate(location, null));
        }

        @Test
        void storeWithParent_isRejected() {
            StockLocationJpa parent = location("MAGASIN", LocationType.STORE, null);
            StockLocationJpa location = location("MAGASIN-2", LocationType.STORE, parent);
            assertThrows(DomainException.class, () -> policy.validateForCreate(location, parent));
        }
    }

    @Nested
    class Reserve {

        @Test
        void reserveWithoutParent_isValid() {
            StockLocationJpa location = location("RESERVE", LocationType.RESERVE, null);
            assertDoesNotThrow(() -> policy.validateForCreate(location, null));
        }

        @Test
        void reserveWithStoreParent_isValid() {
            StockLocationJpa parent = location("MAGASIN", LocationType.STORE, null);
            StockLocationJpa location = location("RESERVE", LocationType.RESERVE, parent);
            assertDoesNotThrow(() -> policy.validateForCreate(location, parent));
        }
    }

    @Nested
    class Vehicle {

        @Test
        void vehicleWithoutParent_isValid() {
            StockLocationJpa location = location("VEHICULE", LocationType.VEHICLE, null);
            assertDoesNotThrow(() -> policy.validateForCreate(location, null));
        }

        @Test
        void vehicleWithParent_isRejected() {
            StockLocationJpa parent = location("MAGASIN", LocationType.STORE, null);
            StockLocationJpa location = location("VEHICULE", LocationType.VEHICLE, parent);
            assertThrows(DomainException.class, () -> policy.validateForCreate(location, parent));
        }
    }

    @Nested
    class Custom {

        @Test
        void customWithParent_isValid() {
            StockLocationJpa parent = location("MAGASIN", LocationType.STORE, null);
            StockLocationJpa location = location("RAYON_01", LocationType.CUSTOM, parent);
            assertDoesNotThrow(() -> policy.validateForCreate(location, parent));
        }

        @Test
        void customWithoutParent_isRejected() {
            StockLocationJpa location = location("RAYON_01", LocationType.CUSTOM, null);
            assertThrows(DomainException.class, () -> policy.validateForCreate(location, null));
        }
    }

    @Nested
    class SoftValidation {

        @Test
        void softValidationDoesNotThrow() {
            StockLocationJpa location = location("RAYON_01", LocationType.CUSTOM, null);
            assertDoesNotThrow(() -> policy.validateSoft(location, null));
        }
    }

    private static StockLocationJpa location(String code, LocationType type, StockLocationJpa parent) {
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(UUID.randomUUID().toString());
        loc.setCode(code);
        loc.setLabel(code);
        loc.setType(type);
        loc.setParent(parent);
        loc.setActive(true);
        loc.setDisplayOrder(0);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        return loc;
    }
}
