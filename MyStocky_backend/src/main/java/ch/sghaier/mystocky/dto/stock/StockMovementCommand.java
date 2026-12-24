package ch.sghaier.mystocky.dto.stock;

import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StockMovementCommand {

    private String id;
    private String produitId;
    private String sku;
    private String unite;
    private String localisationSource;
    private String localisationDestination;

    private BigDecimal quantite; // TOUJOURS POSITIVE (unite stock)

    /** Audit conversion: unite saisie par l'utilisateur (ex: carton). */
    private String uniteSaisie;
    /** Audit conversion: quantite saisie dans l'unite saisie. */
    private BigDecimal quantiteSaisie;
    /** Audit conversion: quantite convertie dans l'unite de stock. */
    private BigDecimal quantiteConvertie;

    private MovementType type;   // IN | OUT

    private String origin;
    private OriginType originType;
    private String originId;
    private String referenceId;
    private String referenceNumber;
    private String factureType;
    private String factureNature;
    private Boolean tvaApplicable;
    private BigDecimal tauxTva;

    private String transferId;
    private String notes;
    private String unitCode;
    private String idempotencyKey;

    private LocalDateTime timestamp;
    private String userId;

}
