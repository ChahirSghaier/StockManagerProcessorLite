package ch.sghaier.mystocky.transfer.domain.immediate;

import java.util.List;

public record ImmediateTransferResult(String transferId, String status, String fromLocationCode,
                                      String toLocationCode, List<ImmediateTransferLine> items) {
    public ImmediateTransferResult {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
