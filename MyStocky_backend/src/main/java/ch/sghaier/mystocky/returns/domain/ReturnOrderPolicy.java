package ch.sghaier.mystocky.returns.domain;

public class ReturnOrderPolicy {

    public void validateConfirm(ReturnOrder r) {
        if (r.status() != ReturnOrderStatus.DRAFT) {
            throw new IllegalStateException("Cannot confirm return in state: " + r.status());
        }
        if (r.lines().isEmpty()) {
            throw new IllegalStateException("Cannot confirm return with no lines");
        }
        if (r.lines().stream().anyMatch(l -> l.originalMovementId() == null)) {
            throw new IllegalStateException("All return lines must reference an original movement");
        }
    }

    public void validateComplete(ReturnOrder r) {
        if (!r.status().canComplete()) {
            throw new IllegalStateException("Cannot complete return in state: " + r.status());
        }
    }

    public void validateCancel(ReturnOrder r) {
        if (r.status().isTerminal()) {
            throw new IllegalStateException("Cannot cancel return in terminal state: " + r.status());
        }
    }
}
