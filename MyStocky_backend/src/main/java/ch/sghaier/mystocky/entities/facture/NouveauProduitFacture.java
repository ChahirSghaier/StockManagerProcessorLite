package ch.sghaier.mystocky.entities.facture;

import ch.sghaier.mystocky.dto.facture.NouveauProduitFactureRequest;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NouveauProduitFacture {

    private String sku;
    private String nom;
    private String categorieId;
    private String description;
    private String codeBarres;
    private String uniteStockBase;
    private BigDecimal quantiteMin;
    private BigDecimal quantiteMax;
    private BigDecimal prixVente;
    private String devise;
    private Boolean tvaInclusePrixAchat;
    private Boolean tvaApplicable;
    private BigDecimal tauxTva;
    private Map<String, Object> attributs;

    public static NouveauProduitFacture fromRequest(NouveauProduitFactureRequest request) {
        if (request == null) {
            return null;
        }

        return NouveauProduitFacture.builder()
                .sku(request.getSku())
                .nom(request.getNom())
                .categorieId(request.getCategorieId())
                .description(request.getDescription())
                .codeBarres(request.getCodeBarres())
                .uniteStockBase(request.getUniteStockBase())
                .quantiteMin(request.getQuantiteMin())
                .quantiteMax(request.getQuantiteMax())
                .prixVente(request.getPrixVente())
                .devise(request.getDevise())
                .tvaInclusePrixAchat(request.getTvaInclusePrixAchat())
                .tvaApplicable(request.getTvaApplicable())
                .tauxTva(request.getTauxTva())
                .attributs(request.getAttributs())
                .build();
    }
}
