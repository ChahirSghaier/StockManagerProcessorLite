package ch.sghaier.mystocky.inventory.domain.session;

import java.util.EnumSet;
import java.util.Set;

public enum InventorySessionStatus {
    DRAFT,
    OPEN,
    COUNTING,
    REVIEW,
    APPROVED,
    CANCELLED;

    private static final Set<InventorySessionStatus> CANCELLABLE = EnumSet.of(DRAFT, OPEN, COUNTING);
    private static final Set<InventorySessionStatus> TERMINAL = EnumSet.of(APPROVED, CANCELLED);
    private static final Set<InventorySessionStatus> WRITE_FROZEN = EnumSet.of(REVIEW, APPROVED, CANCELLED);

    public boolean canTransitionTo(InventorySessionStatus target) {
        if (this == DRAFT) return target == OPEN || target == CANCELLED;
        if (this == OPEN) return target == COUNTING || target == CANCELLED;
        if (this == COUNTING) return target == REVIEW || target == CANCELLED;
        if (this == REVIEW) return target == APPROVED;
        return false;
    }

    public boolean isTerminal() {
        return TERMINAL.contains(this);
    }

    public boolean isWriteFrozen() {
        return WRITE_FROZEN.contains(this);
    }

    public boolean isCancellable() {
        return CANCELLABLE.contains(this);
    }
}
