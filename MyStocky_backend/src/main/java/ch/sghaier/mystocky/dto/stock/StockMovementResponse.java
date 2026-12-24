package ch.sghaier.mystocky.dto.stock;

import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@Builder
public class StockMovementResponse {

    private String id;
    private String produitId;
    private String sku;
    private String unite;
    private BigDecimal quantite;
    private String uniteSaisie;
    private BigDecimal quantiteSaisie;
    private BigDecimal quantiteConvertie;
    private MovementType type;
    private String localisationSource;
    private String localisationDestination;
    private String origin;
    private String referenceId;
    private String referenceNumber;
    private String factureType;
    private String factureNature;
    private Boolean tvaApplicable;
    private BigDecimal tauxTva;
    private String notes;
    private String userId;
    private String performedBy;
    private LocalDateTime createdAt;

    public static StockMovementResponse from(StockMovementCommand m) {
        return StockMovementResponse.builder()
                .id(m.getId())
                .produitId(m.getProduitId())
                .sku(m.getSku())
                .unite(m.getUnite())
                .quantite(m.getQuantite())
                .uniteSaisie(m.getUniteSaisie())
                .quantiteSaisie(m.getQuantiteSaisie())
                .quantiteConvertie(m.getQuantiteConvertie())
                .type(m.getType())
                .localisationSource(LocationDisplayHelper.normalizeCode(m.getLocalisationSource()))
                .localisationDestination(LocationDisplayHelper.normalizeCode(m.getLocalisationDestination()))
                .origin(m.getOrigin())
                .referenceId(m.getReferenceId())
                .referenceNumber(m.getReferenceNumber())
                .factureType(m.getFactureType())
                .factureNature(m.getFactureNature())
                .tvaApplicable(m.getTvaApplicable())
                .tauxTva(m.getTauxTva())
                .notes(m.getNotes())
                .userId(m.getUserId())
                .performedBy(m.getUserId())
                .createdAt(m.getTimestamp())
                .build();
    }
}
