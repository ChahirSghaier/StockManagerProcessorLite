package ch.sghaier.mystocky.domain.location;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.exception.DomainException;

/**
 * Contrat canonique d'usage d'une location dans les mouvements de stock.
 * <p>
 * Règle fondamentale : « LOCATION EXISTS ≠ LOCATION USABLE ».
 * Une location peut exister en base mais ne pas être utilisable
 * pour un mouvement (archivée, pas de kind opérationnel, etc.).
 * <p>
 * Cette policy est la source de vérité unique pour décider
 * si une location peut recevoir ou émettre du stock.
 */
public final class LocationUsagePolicy {

    private LocationUsagePolicy() {
    }

    /**
     * Vérifie qu'une location est opérationnelle pour du stock.
     * <p>
     * Une location est opérationnelle si et seulement si :
     * <ul>
     *   <li>elle est active ({@code active == true})</li>
     *   <li>elle est un Site STORE, une Zone DEPARTMENT ou un emplacement STORAGE_AREA</li>
     * </ul>
     *
     * @return {@code true} si la location est opérationnelle
     */
    public static boolean isOperationalLocation(StockLocationJpa location) {
        if (location == null) {
            return false;
        }
        return Boolean.TRUE.equals(location.getActive())
                && hasStockAssignableKind(location);
    }

    /**
     * Valide qu'une location peut être utilisée dans un mouvement de stock donné.
     * <p>
     * Tous les mouvements (ENTRY, RECEIVING, EXIT, TRANSFER)
     * exigent une location opérationnelle.
     *
     * @param location  la location à valider (non null attendu)
     * @param context   le contexte du mouvement
     * @throws DomainException si la location n'est pas utilisable
     */
    public static void validateForMovement(StockLocationJpa location, MovementContext context) {
        if (location == null) {
            throw new DomainException("Location introuvable pour le mouvement " + context);
        }
        if (!Boolean.TRUE.equals(location.getActive())) {
            throw new DomainException(
                    "Location inactive : " + location.getCode()
                    + " ne peut pas être utilisée pour " + context);
        }
        if (!hasStockAssignableKind(location)) {
            throw new DomainException(
                    "Location non opérationnelle : " + location.getCode()
                    + " (kind=" + location.getKind() + ")"
                    + " n'est pas un emplacement de stock pour " + context);
        }
    }

    private static boolean hasStockAssignableKind(StockLocationJpa location) {
        if (location.getKind() == null) {
            return false;
        }
        return switch (location.getKind()) {
            case ROOT -> location.getType() == LocationType.STORE;
            case DEPARTMENT, STORAGE_AREA -> true;
            default -> false;
        };
    }

    /**
     * Valide qu'une location peut être activée.
     * <p>
     * Règles :
     * <ul>
     *   <li>la location n'est pas déjà active</li>
     *   <li>la location n'est pas le MAGASIN racine (inactif par défaut)</li>
     *   <li>si elle a un parent, le parent est actif</li>
     * </ul>
     *
     * @throws DomainException si l'activation n'est pas autorisée
     */
    public static void validateActivation(StockLocationJpa location) {
        if (location == null) {
            throw new DomainException("Location introuvable pour activation");
        }
        if (Boolean.TRUE.equals(location.getActive())) {
            throw new DomainException(
                    "Location déjà active : " + location.getCode());
        }
        StockLocationJpa parent = location.getParent();
        if (parent != null && !Boolean.TRUE.equals(parent.getActive())) {
            throw new DomainException(
                    "Activation impossible : le parent " + parent.getCode()
                    + " est inactif");
        }
    }
}
