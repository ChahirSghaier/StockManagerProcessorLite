package ch.sghaier.mystocky.entities.stock;

import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StockInfo implements Cloneable {
    private String unite;
    private BigDecimal quantiteActuelle;
    private BigDecimal quantiteMin;
    private BigDecimal quantiteMax;
    private BigDecimal pourcentageStock;
    private String localisation;
    private LocalDateTime lastUpdate;
    private String notes;

    /**
     * Repartition des quantites par localisation pour une unite donnee.
     * Exemple: {"WAREHOUSE_A": 12, "SHOP": 3}
     */
    private Map<String, BigDecimal> quantitesParLocalisation;

    public static StockInfo fromRequest(AdjustStockRequest request) {
        BigDecimal quantite = request.getQuantiteDelta() != null ? request.getQuantiteDelta() : BigDecimal.ZERO;
        String localisation = request.getLocalisation();

        Map<String, BigDecimal> byLocation = new LinkedHashMap<>();
        if (localisation != null && !localisation.isBlank() && quantite.compareTo(BigDecimal.ZERO) > 0) {
            byLocation.put(localisation, quantite);
        }

        return StockInfo.builder()
                .unite(request.getUnite())
                .quantiteActuelle(quantite)
                .quantiteMin(request.getQuantiteMin())
                .quantiteMax(request.getQuantiteMax())
                .localisation(localisation)
                .lastUpdate(LocalDateTime.now())
                .notes(request.getNotes())
                .quantitesParLocalisation(byLocation)
                .build();
    }

    @Override
    public StockInfo clone() {
        Map<String, BigDecimal> repartitionCopy = null;
        if (this.quantitesParLocalisation != null) {
            repartitionCopy = new LinkedHashMap<>(this.quantitesParLocalisation);
        }

        return StockInfo.builder()
                .unite(this.unite)
                .quantiteActuelle(this.quantiteActuelle)
                .quantiteMin(this.quantiteMin)
                .quantiteMax(this.quantiteMax)
                .pourcentageStock(this.pourcentageStock)
                .localisation(this.localisation)
                .lastUpdate(this.lastUpdate)
                .notes(this.notes)
                .quantitesParLocalisation(repartitionCopy)
                .build();
    }
}
