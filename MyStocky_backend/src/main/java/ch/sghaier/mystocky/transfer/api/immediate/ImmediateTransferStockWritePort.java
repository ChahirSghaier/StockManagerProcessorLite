package ch.sghaier.mystocky.transfer.api.immediate;

import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferMovement;

public interface ImmediateTransferStockWritePort {
    boolean write(ImmediateTransferMovement movement);
}
