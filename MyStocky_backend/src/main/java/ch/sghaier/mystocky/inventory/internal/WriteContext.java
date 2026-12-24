package ch.sghaier.mystocky.inventory.internal;

public enum WriteContext {
    COMMAND,
    SESSION,
    MIGRATION,
    REBUILD,
    RESERVATION_CONSUMPTION,
    PURCHASE_RECEIPT,
    TRANSFER,
    UNKNOWN
}
