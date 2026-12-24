package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Garde d'existence des localisations dans les mutations de stock.
 * <p>
 * Règle E5 : toute écriture ciblant un code fourni par un payload (requête)
 * doit viser une localisation existante dans stock_locations. Les localisations
 * issues du stock existant d'un produit (continuité legacy) ne sont pas
 * contrôlées ici : seuls les codes demandés explicitement par un appelant.
 */
@Component
@RequiredArgsConstructor
public class StockLocationGuard {

    private final JpaStockLocationRepository stockLocationRepository;

    public void requireKnownLocation(String locationCode) {
        String normalized = StockLocationSupport.trimToNull(StockLocationSupport.normalizeLocationCode(locationCode));
        if (normalized == null) {
            return;
        }
        if (!stockLocationRepository.existsByCode(normalized)) {
            throw new IllegalArgumentException(
                    "Localisation inconnue dans stock_locations: '" + normalized
                            + "' (toute ecriture doit cibler une localisation existante)"
            );
        }
    }
}
