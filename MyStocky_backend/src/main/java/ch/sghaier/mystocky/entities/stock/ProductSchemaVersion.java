package ch.sghaier.mystocky.entities.stock;

/**
 * Définit les versions du contrat JSON pour les attributs et la configuration du produit.
 * 
 * V1 : Version implicite actuelle (unitSystem, unitPricing).
 *      Tolérance totale à la lecture, injection systématique à l'écriture.
 */
public enum ProductSchemaVersion {
    V1
}
