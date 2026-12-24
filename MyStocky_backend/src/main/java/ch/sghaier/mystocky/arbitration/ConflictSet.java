package ch.sghaier.mystocky.arbitration;

import java.util.List;

public record ConflictSet(List<Conflict> conflicts) {
    public boolean hasConflicts() { return !conflicts.isEmpty(); }

    public record Conflict(ConflictType type, String withIntentId, String resourceKey, String description) {}
}
