package ch.sghaier.mystocky.entities.stock;

public enum MovementType {
    IN,
    OUT,
    INITIALIZATION,
    TRANSFER,

    // Valeurs legacy conservees pour relire les anciens mouvements Mongo sans casser les ecrans admin/audit.
    PURCHASE_IN,
    PURCHASE_OUT,
    SALE_IN,
    SALE_OUT,
    TRANSFER_IN,
    TRANSFER_OUT,
    STOCK_IN,
    STOCK_OUT,
    RETURN_IN,
    RETURN_OUT,
    ADJUSTMENT,
    ADJUSTMENT_IN,
    ADJUSTMENT_OUT
}
