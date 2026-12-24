package ch.sghaier.mystocky.transfer.domain.immediate;

public record ImmediateTransferOperation(String requestKey, String payloadFingerprint,
                                         ImmediateTransferResult result) {}
