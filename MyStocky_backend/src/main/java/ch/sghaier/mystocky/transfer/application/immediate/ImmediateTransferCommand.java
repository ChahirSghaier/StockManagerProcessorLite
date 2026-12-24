package ch.sghaier.mystocky.transfer.application.immediate;

import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferRequestLine;

import java.util.List;

public record ImmediateTransferCommand(String fromLocationCode, String toLocationCode, String requestKey,
                                       List<ImmediateTransferRequestLine> items) {}
