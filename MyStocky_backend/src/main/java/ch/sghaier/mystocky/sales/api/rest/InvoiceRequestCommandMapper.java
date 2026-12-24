package ch.sghaier.mystocky.sales.api.rest;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FacturePartyRequest;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureBatchRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.dto.facture.RefundRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.NouveauProduitFacture;
import ch.sghaier.mystocky.sales.application.invoice.AddInvoiceLineCommand;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.RemoveInvoiceLineCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceBatchCommand;
import ch.sghaier.mystocky.sales.application.invoice.RefundPaymentCommand;
import ch.sghaier.mystocky.sales.application.invoice.UpdateInvoiceCommand;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class InvoiceRequestCommandMapper {
    public CreateInvoiceCommand toCreateCommand(CreateFactureRequest request, String actorId, boolean admin) {
        Facture draft = toDraft(request, actorId, false);
        return new CreateInvoiceCommand(
                draft,
                request.getMontantHT(),
                request.getTva(),
                request.getMontantTTC(),
                Boolean.TRUE.equals(request.getCreationEnAttente()),
                actorId,
                admin
        );
    }

    public UpdateInvoiceCommand toUpdateCommand(String invoiceId, CreateFactureRequest request, String actorId) {
        return new UpdateInvoiceCommand(
                invoiceId,
                toDraft(request, actorId, request.getLignes() != null),
                request.getLignes() != null,
                request.getMontantHT(),
                request.getTva(),
                request.getMontantTTC(),
                actorId
        );
    }

    public AddInvoiceLineCommand toAddLineCommand(String invoiceId, LigneFactureRequest request, String actorId) {
        return new AddInvoiceLineCommand(invoiceId, toLine(request), actorId);
    }

    public RemoveInvoiceLineCommand toRemoveLineCommand(String invoiceId, int index, String actorId) {
        return new RemoveInvoiceLineCommand(invoiceId, index, actorId);
    }

    public PayInvoiceCommand toPayCommand(String invoiceId, PaiementFactureRequest request, String actorId) {
        return new PayInvoiceCommand(invoiceId, actorId, request.getModePaiement(), request.getMontant(),
                request.getReference(), request.getDateEcheance(), request.getIdempotencyKey());
    }

    public PayInvoiceBatchCommand toPayBatchCommand(String invoiceId, PaiementFactureBatchRequest request,
                                                     String actorId) {
        List<PayInvoiceCommand> payments = request == null || request.getPaiements() == null
                ? List.of()
                : request.getPaiements().stream()
                        .map(payment -> payment == null ? null : toPayCommand(invoiceId, payment, actorId))
                        .toList();
        return new PayInvoiceBatchCommand(invoiceId, actorId, payments);
    }

    public RefundPaymentCommand toRefundCommand(String invoiceId, RefundRequest request, String actorId) {
        return new RefundPaymentCommand(invoiceId, actorId, request.getModePaiement(), request.getMontant(),
                request.getIdempotencyKey(), request.getReference());
    }

    private Facture toDraft(CreateFactureRequest request, String actorId, boolean preserveMissingLines) {
        Facture draft = new Facture();
        draft.setNumeroFacture(request.getNumeroFacture());
        draft.setType(request.getTypeFacture() != null ? request.getTypeFacture() : TypeFacture.VENTE);
        draft.setDateEmission(request.getDateEmission());
        draft.setFournisseurId(request.getFournisseurId());
        draft.setFournisseur(request.getFournisseur());
        draft.setAgentId(actorId);
        draft.setVendeur(toParty(request.getVendeur(), false));
        draft.setAcheteur(toParty(request.getAcheteur(), TypeFacture.VENTE.equals(draft.getType())));
        draft.setStatut(FactureStatus.EN_ATTENTE);
        draft.setDocumentScanne(request.getDocumentScanne());
        draft.setLignes(request.getLignes() == null && preserveMissingLines
                ? null
                : toLines(request.getLignes()));
        return draft;
    }

    private FactureParty toParty(FacturePartyRequest party, boolean customerIdentityAllowed) {
        if (party == null) return null;
        return FactureParty.builder()
                .nom(party.getNom())
                .adresse(party.getAdresse())
                .matriculeFiscal(party.getMatriculeFiscal())
                .customerId(customerIdentityAllowed ? party.getCustomerId() : null)
                .build();
    }

    private List<LigneFacture> toLines(List<LigneFactureRequest> lines) {
        if (lines == null || lines.isEmpty()) return List.of();
        return lines.stream().map(this::toLine).toList();
    }

    private LigneFacture toLine(LigneFactureRequest line) {
        // UpdateInvoiceUseCase validates line ownership before the ID reaches persistence.
        BigDecimal subtotal = line.getSousTotal();
        if (subtotal == null && line.getPrixUnitaire() != null && line.getQuantite() != null) {
            subtotal = line.getPrixUnitaire().multiply(BigDecimal.valueOf(line.getQuantite()));
        }
        return LigneFacture.builder()
                .id(line.getLineId())
                .produitId(line.getProduitId())
                .serviceId(line.getServiceId())
                .nomProduit(line.getNomProduit())
                .quantite(line.getQuantite())
                .unite(line.getUnite())
                .localisation(line.getLocalisation())
                .prixUnitaire(line.getPrixUnitaire())
                .sousTotal(subtotal != null ? subtotal : BigDecimal.ZERO)
                .horsStock(Boolean.TRUE.equals(line.getHorsStock()))
                .prixTtcSaisi(line.getPrixTtcSaisi())
                .sourcePurchaseInvoiceId(line.getSourcePurchaseInvoiceId())
                .nouveauProduit(NouveauProduitFacture.fromRequest(line.getNouveauProduit()))
                .build();
    }
}
