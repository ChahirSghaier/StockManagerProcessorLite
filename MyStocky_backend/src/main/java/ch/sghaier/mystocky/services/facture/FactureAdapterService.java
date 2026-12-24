package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FacturePartyRequest;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.NouveauProduitFacture;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;

@Service
@RequiredArgsConstructor
public class FactureAdapterService {

    private final FactureTotalsService factureTotalsService;
    private final FactureTaxService factureTaxService;
    private final InvoiceLineUnitEnrichmentService invoiceLineUnitEnrichmentService;

    public Facture toFacture(CreateFactureRequest request, String userId) {
        Facture facture = new Facture();
        facture.setNumeroFacture(request.getNumeroFacture());
        facture.setVendeur(mapParty(request.getVendeur(), false));
        facture.setAcheteur(mapParty(request.getAcheteur(), request.getTypeFacture() == null
                || TypeFacture.VENTE.equals(request.getTypeFacture())));
        facture.setDateEmission(request.getDateEmission());
        facture.setAgentId(userId);
        facture.setDocumentScanne(request.getDocumentScanne());
        facture.setType(request.getTypeFacture() != null ? request.getTypeFacture() : TypeFacture.VENTE);
        facture.setStatut(FactureStatus.EN_ATTENTE);

        facture.setLignes(mapLignes(request.getLignes()));
        invoiceLineUnitEnrichmentService.enrichLines(facture.getLignes());
        factureTaxService.prepareForRequest(facture, request);
        factureTotalsService.applyPersistentTotalsFromRequest(facture, request);
        refreshNature(facture);
        return facture;
    }

    public void updateFacture(Facture facture, CreateFactureRequest request, String userId) {
        facture.setNumeroFacture(request.getNumeroFacture());
        facture.setVendeur(mapParty(request.getVendeur(), false));
        facture.setAcheteur(mapParty(request.getAcheteur(), request.getTypeFacture() == null
                || TypeFacture.VENTE.equals(request.getTypeFacture())));
        facture.setDateEmission(request.getDateEmission());
        facture.setAgentId(userId);

        if (request.getTypeFacture() != null) {
            facture.setType(request.getTypeFacture());
        }
        if (request.getDocumentScanne() != null) {
            facture.setDocumentScanne(request.getDocumentScanne());
        }
        if (request.getLignes() != null) {
            facture.setLignes(mapLignes(request.getLignes()));
            invoiceLineUnitEnrichmentService.enrichLines(facture.getLignes());
        }

        factureTaxService.prepareForRequest(facture, request);
        factureTotalsService.applyPersistentTotalsFromRequest(facture, request);
        refreshNature(facture);
    }

    private List<LigneFacture> mapLignes(List<LigneFactureRequest> lignes) {
        if (lignes == null || lignes.isEmpty()) {
            return List.of();
        }

        return lignes.stream()
                .map(l -> {
                    BigDecimal sousTotal = l.getSousTotal();
                    if (sousTotal == null && l.getPrixUnitaire() != null && l.getQuantite() != null) {
                        sousTotal = l.getPrixUnitaire().multiply(BigDecimal.valueOf(l.getQuantite()));
                    }
                    return LigneFacture.builder()
                            .produitId(l.getProduitId())
                            .serviceId(l.getServiceId())
                            .nomProduit(l.getNomProduit())
                            .quantite(l.getQuantite())
                            .unite(l.getUnite())
                            .localisation(l.getLocalisation())
                            .prixUnitaire(l.getPrixUnitaire())
                            .sousTotal(sousTotal != null ? sousTotal : BigDecimal.ZERO)
                            .horsStock(l.getHorsStock() != null && l.getHorsStock())
                            .prixTtcSaisi(l.getPrixTtcSaisi())
                            .sourcePurchaseInvoiceId(l.getSourcePurchaseInvoiceId())
                            .nouveauProduit(NouveauProduitFacture.fromRequest(l.getNouveauProduit()))
                            .build();
                })
                .toList();
    }

    private FactureParty mapParty(FacturePartyRequest request, boolean customerIdentityAllowed) {
        if (request == null) {
            return null;
        }

        return FactureParty.builder()
                .nom(request.getNom())
                .adresse(request.getAdresse())
                .matriculeFiscal(request.getMatriculeFiscal())
                .customerId(customerIdentityAllowed ? request.getCustomerId() : null)
                .build();
    }

    private void refreshNature(Facture facture) {
        facture.setNature(FactureNatureRules.resolve(facture.getType(), facture.getLignes()));
    }
}
