package ch.sghaier.mystocky.sales.domain;

public class SalesOrderPolicy {

    public void validateConfirm(SalesOrder so) {
        if (so.status() != SalesOrderStatus.DRAFT) {
            throw new IllegalStateException("Cannot confirm SO in state: " + so.status());
        }
        if (so.lines().isEmpty()) {
            throw new IllegalStateException("Cannot confirm SO with no lines");
        }
        if (so.lines().stream().anyMatch(l -> l.reservationId() == null)) {
            throw new IllegalStateException("All lines must have a reservation before confirmation");
        }
    }

    public void validateFulfill(SalesOrder so) {
        if (!so.status().canFulfill()) {
            throw new IllegalStateException("Cannot fulfill SO in state: " + so.status());
        }
        if (so.lines().isEmpty()) {
            throw new IllegalStateException("Cannot fulfill SO with no lines");
        }
    }

    public void validateCancel(SalesOrder so) {
        if (so.status().isTerminal()) {
            throw new IllegalStateException("Cannot cancel SO in terminal state: " + so.status());
        }
    }
}
