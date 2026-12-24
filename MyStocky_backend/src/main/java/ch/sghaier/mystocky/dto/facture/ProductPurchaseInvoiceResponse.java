package ch.sghaier.mystocky.dto.facture;

import ch.sghaier.mystocky.entities.facture.FactureStatus;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ProductPurchaseInvoiceResponse {
    private String factureId;
    private String numeroFacture;
    private String fournisseurId;
    private String fournisseur;
    private LocalDate dateEmission;
    private FactureStatus statut;

    private BigDecimal quantite;
    private String unite;
    private BigDecimal prixUnitaire;
    
    private BigDecimal montantLigne;

    private LocalDateTime dateCreation;
    private String source;
}
