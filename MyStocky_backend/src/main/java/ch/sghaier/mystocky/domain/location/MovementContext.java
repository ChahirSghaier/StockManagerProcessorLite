package ch.sghaier.mystocky.domain.location;

/**
 * Contexte métier dans lequel une location est utilisée.
 * Détermine quelles règles de validation s'appliquent.
 */
public enum MovementContext {
    ENTRY,
    RECEIVING,
    EXIT,
    TRANSFER_SOURCE,
    TRANSFER_DESTINATION
}
