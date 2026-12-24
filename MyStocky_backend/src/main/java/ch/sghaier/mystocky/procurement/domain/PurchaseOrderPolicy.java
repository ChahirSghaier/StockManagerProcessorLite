package ch.sghaier.mystocky.procurement.domain;

public class PurchaseOrderPolicy {

    public void validateSubmit(PurchaseOrder po) {
        if (po.status() != PurchaseOrderStatus.DRAFT) {
            throw new IllegalStateException("Cannot submit PO in state: " + po.status());
        }
        if (po.lines().isEmpty()) {
            throw new IllegalStateException("Cannot submit PO with no lines");
        }
    }

    public void validateApprove(PurchaseOrder po) {
        if (po.status() != PurchaseOrderStatus.PENDING) {
            throw new IllegalStateException("Cannot approve PO in state: " + po.status());
        }
    }

    public void validateCancel(PurchaseOrder po) {
        if (po.status().isTerminal()) {
            throw new IllegalStateException("Cannot cancel PO in terminal state: " + po.status());
        }
    }

    public void validateStockMovementAllowed(PurchaseOrder po) {
        if (po.status() == PurchaseOrderStatus.CANCELLED) {
            throw new IllegalStateException(
                "Cannot produce StockMovement for cancelled PO: " + po.id());
        }
    }

    public void validateReceive(PurchaseOrder po, int lineIndex) {
        if (!po.status().canReceive()) {
            throw new IllegalStateException("Cannot receive goods in state: " + po.status());
        }
        if (lineIndex < 0 || lineIndex >= po.lines().size()) {
            throw new IllegalArgumentException("Invalid line index: " + lineIndex);
        }
        if (!po.lines().get(lineIndex).isReceivable()) {
            throw new IllegalStateException("Line " + lineIndex + " is already complete");
        }
    }

    public void validateClose(PurchaseOrder po) {
        if (po.status().isTerminal()) {
            throw new IllegalStateException("Cannot close PO in terminal state: " + po.status());
        }
        if (!po.lines().stream().allMatch(l -> l.status() == PurchaseOrderLineStatus.COMPLETE)) {
            throw new IllegalStateException("Cannot close PO with incomplete lines");
        }
    }

    public void validateReceiveQuantity(double quantity, double remaining) {
        if (quantity <= 0) {
            throw new IllegalArgumentException("Receipt quantity must be positive");
        }
        if (quantity > remaining) {
            throw new IllegalArgumentException(
                "Receipt quantity " + quantity + " exceeds remaining " + remaining);
        }
    }
}
