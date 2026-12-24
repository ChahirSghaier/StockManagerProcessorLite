package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import lombok.extern.slf4j.Slf4j;

/**
 * @deprecated Replaced by LocationHierarchyPolicy + domain invariants. Retained only
 * for the StockLocationHierarchyMigrationService legacy data migration.
 * Will be removed in P1.6.
 */
@Deprecated
@Slf4j
@org.springframework.stereotype.Service
public class StockLocationPolicy {

    public void validateForCreate(StockLocationJpa location, StockLocationJpa parent) {
        LocationType type = location.getType();
        doValidate(type, location, parent, false);
    }

    public void validateSoft(StockLocationJpa location, StockLocationJpa parent) {
        try {
            validateForCreate(location, parent);
        } catch (DomainException e) {
            String parentId = location.getParent() != null ? location.getParent().getId() : "null";
            log.warn("INVARIANT SOFT FAIL [{}] {} - parentId={} : {}",
                    location.getCode(), location.getType(), parentId, e.getMessage());
        }
    }

    public void validateParentChange(StockLocationJpa location, StockLocationJpa newParent, StockLocationJpa oldParent) {
        LocationType type = location.getType();
        doValidate(type, location, newParent, true);
    }

    private void doValidate(LocationType type, StockLocationJpa location, StockLocationJpa parent, boolean isUpdate) {
        switch (type) {
            case STORE -> validateStore(location, parent, isUpdate);
            case RESERVE -> validateOptionalStoreParent(location, parent, "RESERVE", isUpdate);
            case VEHICLE -> validateTransit(location, parent, isUpdate);
            case CUSTOM -> validateChild(location, parent, isUpdate);
        }
    }

    private void validateStore(StockLocationJpa location, StockLocationJpa parent, boolean isUpdate) {
        if (parent != null) {
            throw new DomainException("STORE ne peut pas avoir de parent - code=" + location.getCode());
        }
    }

    private void validateChild(StockLocationJpa location, StockLocationJpa parent, boolean isUpdate) {
        if (parent == null) {
            throw new DomainException("CUSTOM doit avoir un parent - code=" + location.getCode());
        }
    }

    private void validateOptionalStoreParent(StockLocationJpa location, StockLocationJpa parent, String typeLabel, boolean isUpdate) {
        if (parent != null && parent.getType() != LocationType.STORE) {
            throw new DomainException(typeLabel + " doit etre sans parent ou lie a un STORE - code="
                    + location.getCode() + " parentType=" + parent.getType());
        }
    }

    private void validateTransit(StockLocationJpa location, StockLocationJpa parent, boolean isUpdate) {
        if (parent != null) {
            throw new DomainException("VEHICLE ne peut pas avoir de parent - code=" + location.getCode());
        }
    }

    private static boolean isType(StockLocationJpa loc, LocationType expected) {
        return loc != null && loc.getType() == expected;
    }
}
