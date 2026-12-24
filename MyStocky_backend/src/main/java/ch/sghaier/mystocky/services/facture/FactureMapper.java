package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.FacturePartyResponse;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureResponse;
import ch.sghaier.mystocky.dto.facture.PaiementFactureResponse;
import ch.sghaier.mystocky.dto.facture.RetourFactureResponse;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.PaiementFacture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;

import java.util.List;
import org.springframework.beans.BeanUtils;

public class FactureMapper {

    public static FactureResponse toResponse(Facture facture) {
        if (facture == null) {
            return null;
        }

        FactureNature nature = facture.getNature();
        if (nature == null) {
            nature = FactureNatureRules.resolve(facture.getType(), facture.getLignes());
        }

        return FactureResponse.builder()
                .id(facture.getId())
                .type(facture.getType())
                .nature(nature)
                .stockImpacting(FactureNatureRules.hasStockImpact(nature))
                .horsStock(FactureNature.HORS_STOCK.equals(nature))
                .numeroFacture(facture.getNumeroFacture())
                .fournisseurId(facture.getFournisseurId())
                .fournisseur(facture.getFournisseur())
                .vendeur(mapParty(facture.getVendeur()))
                .acheteur(mapParty(facture.getAcheteur()))
                .dateEmission(facture.getDateEmission())
                .agentId(facture.getAgentId())
                .sessionId(facture.getSessionId())
                .lignes(toLineResponses(facture.getLignes()))
                .montantHT(facture.getMontantHT())
                .tva(facture.getTva())
                .montantTTC(facture.getMontantTTC())
                .remiseGlobale(facture.getRemiseGlobale())
                .netAEncaisser(facture.netAEncaisser())
                .tvaApplicable(facture.getTvaApplicable())
                .tauxTva(facture.getTauxTva())
                .taxSummary(facture.getTaxSummary() != null ? facture.getTaxSummary() : List.of())
                .totalCostHT(facture.getTotalCostHT())
                .profitHT(facture.getProfitHT())
                .margePct(facture.getMargePct())
                .finalTotalsManagedByBackend(Boolean.TRUE)
                .statut(facture.getStatut())
                .paidByUserId(facture.getPaidByUserId())
                .modePaiement(facture.getModePaiement())
                .montantPaye(facture.getMontantPaye())
                .resteAPayer(facture.getResteAPayer())
                .datePaiement(facture.getDatePaiement())
                .historiquePaiements(toPaiementHistory(facture.getHistoriquePaiements()))
                .historiqueRemboursements(facture.getHistoriqueRemboursements())
                .totalPaid(facture.totalPaid())
                .totalRefunded(facture.totalRefunded())
                .remainingToRefund(facture.remainingToRefund())
                .historiqueRetours(toRetourHistory(facture.getHistoriqueRetours()))
                .annuleeParUserId(facture.getAnnuleeParUserId())
                .dateAnnulation(facture.getDateAnnulation())
                .motifAnnulation(facture.getMotifAnnulation())
                .documentNom(facture.getDocumentNom())
                .typeDocument(facture.getTypeDocument())
                .hasDocument(facture.getDocumentScanne() != null && facture.getDocumentScanne().length > 0)
                .eInvoiceSignatureData(facture.getEInvoiceSignatureData())
                .dateCreation(facture.getDateCreation())
                .dateModification(facture.getDateModification())
                .build();
    }

    private static List<LigneFactureResponse> toLineResponses(
            List<ch.sghaier.mystocky.entities.facture.LigneFacture> source
    ) {
        if (source == null) {
            return null;
        }
        return source.stream()
                .map(FactureMapper::toLineResponse)
                .toList();
    }

    private static LigneFactureResponse toLineResponse(
            ch.sghaier.mystocky.entities.facture.LigneFacture source
    ) {
        if (source == null) {
            return null;
        }
        LigneFactureResponse response = new LigneFactureResponse();
        BeanUtils.copyProperties(source, response);
        response.setLineId(source.getId());
        return response;
    }

    private static FacturePartyResponse mapParty(FactureParty party) {
        if (party == null) {
            return null;
        }

        return FacturePartyResponse.builder()
                .nom(party.getNom())
                .adresse(party.getAdresse())
                .matriculeFiscal(party.getMatriculeFiscal())
                .customerId(party.getCustomerId())
                .build();
    }

    private static List<PaiementFactureResponse> toPaiementHistory(List<PaiementFacture> source) {
        if (source == null || source.isEmpty()) {
            return List.of();
        }

        return source.stream()
                .map(item -> PaiementFactureResponse.builder()
                        .userId(item.getUserId())
                        .modePaiement(item.getModePaiement())
                        .montant(item.getMontant())
                        .datePaiement(item.getDatePaiement())
                        .dateEcheance(item.getDateEcheance())
                        .reference(item.getReference())
                        .cumulPaye(item.getCumulPaye())
                        .resteApresPaiement(item.getResteApresPaiement())
                        .build())
                .toList();
    }

    private static List<RetourFactureResponse> toRetourHistory(List<RetourFacture> source) {
        if (source == null || source.isEmpty()) {
            return List.of();
        }

        return source.stream()
                .map(item -> RetourFactureResponse.builder()
                        .id(item.getId())
                        .ligneIndex(item.getLigneIndex())
                        .stockMovementId(item.getStockMovementId())
                        .cancellationMovementId(item.getCancellationMovementId())
                        .stockMovementApplied(item.getStockMovementApplied())
                        .produitId(item.getProduitId())
                        .nomProduit(item.getNomProduit())
                        .unite(item.getUnite())
                        .quantite(item.getQuantite())
                        .localisation(item.getLocalisation())
                        .prixUnitaire(item.getPrixUnitaire())
                        .montantHtRetour(item.getMontantHtRetour())
                        .montantTvaRetour(item.getMontantTvaRetour())
                        .montantTtcRetour(item.getMontantTtcRetour())
                        .tvaApplicable(item.getTvaApplicable())
                        .tauxTva(item.getTauxTva())
                        .prixTtcSaisi(item.getPrixTtcSaisi())
                        .avoirNumero(item.getAvoirNumero())
                        .montantAvoir(item.getMontantAvoir())
                        .motif(item.getMotif())
                        .userId(item.getUserId())
                        .dateRetour(item.getDateRetour())
                        .actif(item.getActif())
                        .annuleParUserId(item.getAnnuleParUserId())
                        .motifAnnulation(item.getMotifAnnulation())
                        .dateAnnulation(item.getDateAnnulation())
                        .build())
                .toList();
    }
}
