package ch.sghaier.mystocky.services.stock.migration;

import java.util.List;

public record LocationMigrationResult(
    String locationCode,
    String detectedType,
    List<ParentCandidate> candidates,
    MigrationDecision decision,
    String assignedParent
) {}
