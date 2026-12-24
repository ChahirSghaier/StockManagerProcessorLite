package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

public final class InvoiceReturnPolicy {

    public CreatedReturn createSaleReturn(Facture invoice, String productId, String unit,
                                          BigDecimal requestedQuantity, Integer lineIndex,
                                          String requestedLocation, String reason, String actorId,
                                          String returnId, LocalDateTime now) {
        assertSaleReturnAllowed(invoice);
        String normalizedProductId = required(productId, "Produit retour");
        String normalizedUnit = required(unit, "Unite retour");
        BigDecimal quantity = positive(requestedQuantity, "Quantite retour");
        LigneFacture line = resolveLine(invoice, normalizedProductId, normalizedUnit, lineIndex);
        String location = trimToNull(requestedLocation);
        if (location == null) location = trimToNull(line.getLocalisation());
        if (location == null) {
            throw new ConflictException("Emplacement retour obligatoire pour remettre le stock sur le bon emplacement");
        }

        BigDecimal soldQuantity = positive(decimal(line.getQuantite()), "Quantite vendue sur la ligne");
        if (quantity.compareTo(soldQuantity) > 0) {
            throw new ConflictException("Quantite retour invalide: maximum autorise "
                    + soldQuantity.toPlainString() + " " + normalizedUnit);
        }
        assertCumulativeReturnWithinSoldQuantity(invoice, line, normalizedProductId, normalizedUnit, quantity);

        BigDecimal unitPrice = safe(line.getPrixUnitaire());
        InvoiceReturnAmountCalculator.Amounts amounts = InvoiceReturnAmountCalculator.calculate(
                line.getPrixUnitaire(), quantity, line.getTvaApplicable(), line.getTauxTva(),
                line.getPrixTtcSaisi());
        BigDecimal creditAmount = InvoiceReturnCreditCalculator.incrementalCredit(invoice, amounts.totalTtc());
        String creditNumber = null;
        if (creditAmount.compareTo(BigDecimal.ZERO) > 0) {
            creditNumber = generateCreditNumber(invoice, now);
        }

        String normalizedReason = trimToNull(reason);
        if (invoice.getHistoriqueRetours() == null) invoice.setHistoriqueRetours(new ArrayList<>());
        RetourFacture returned = RetourFacture.builder()
                .id(required(returnId, "returnId"))
                .produitId(normalizedProductId)
                .nomProduit(line.getNomProduit())
                .unite(normalizedUnit)
                .quantite(quantity.doubleValue())
                .localisation(location)
                .prixUnitaire(unitPrice)
                .montantHtRetour(amounts.totalHt())
                .montantTvaRetour(amounts.tax())
                .montantTtcRetour(amounts.totalTtc())
                .tvaApplicable(amounts.taxable())
                .tauxTva(amounts.taxRate())
                .prixTtcSaisi(amounts.taxIncluded())
                .avoirNumero(creditNumber)
                .montantAvoir(creditAmount)
                .motif(normalizedReason)
                .userId(actorId)
                .dateRetour(now)
                .actif(true)
                .build();
        invoice.getHistoriqueRetours().add(returned);
        invoice.setStatut(resolveFrozenSalesStatus(invoice));
        invoice.setDateModification(now);

        return new CreatedReturn(returned.getId(), normalizedProductId, normalizedUnit, quantity,
                location, normalizedReason, creditAmount, creditNumber);
    }

    public CancelledReturn cancelSaleReturn(Facture invoice, String requestedReturnId, String reason,
                                            String actorId, LocalDateTime now) {
        assertSaleReturnCancellationAllowed(invoice);
        String returnId = required(requestedReturnId, "retourId");
        RetourFacture returned = resolveActiveReturn(invoice, returnId);
        String productId = required(returned.getProduitId(), "produitId retour");
        String unit = required(returned.getUnite(), "unite retour");
        BigDecimal quantity = positive(decimal(returned.getQuantite()), "Quantite retour");
        String location = trimToNull(returned.getLocalisation());
        String normalizedReason = trimToNull(reason);
        if (normalizedReason == null) normalizedReason = "Annulation du retour";

        returned.setActif(false);
        returned.setAnnuleParUserId(actorId);
        returned.setMotifAnnulation(normalizedReason);
        returned.setDateAnnulation(now);
        if (safe(returned.getMontantAvoir()).compareTo(BigDecimal.ZERO) > 0) {
            returned.setMontantAvoir(BigDecimal.ZERO);
            returned.setAvoirNumero(null);
        }
        invoice.setStatut(resolveFrozenSalesStatus(invoice));
        invoice.setDateModification(now);

        return new CancelledReturn(returnId, productId, unit, quantity, location, normalizedReason);
    }

    private void assertSaleReturnAllowed(Facture invoice) {
        assertSale(invoice);
        if (FactureStatus.ANNULEE.equals(invoice.getStatut())) {
            throw new ConflictException("Facture annulee: retour impossible");
        }
        if (FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) {
            throw new ConflictException("Facture EN_ATTENTE: retour impossible tant que la facture n'est pas validee");
        }
    }

    private void assertSaleReturnCancellationAllowed(Facture invoice) {
        assertSale(invoice);
        if (FactureStatus.ANNULEE.equals(invoice.getStatut())) {
            throw new ConflictException("Facture annulee: annulation retour impossible");
        }
        if (FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) {
            throw new ConflictException("Facture EN_ATTENTE: annulation retour impossible");
        }
        if (invoice.getHistoriqueRetours() == null || invoice.getHistoriqueRetours().isEmpty()) {
            throw new ConflictException("Aucun retour enregistre pour cette facture");
        }
    }

    private void assertSale(Facture invoice) {
        if (invoice == null || invoice.getType() == null || !"VENTE".equals(invoice.getType().name())) {
            throw new ConflictException("Invoice Return VENTE exige une facture de vente");
        }
    }

    private LigneFacture resolveLine(Facture invoice, String productId, String unit, Integer lineIndex) {
        List<LigneFacture> lines = invoice.getLignes() == null ? List.of() : invoice.getLignes();
        if (lines.isEmpty()) throw new ConflictException("Aucune ligne disponible pour enregistrer le retour");

        if (lineIndex != null) {
            if (lineIndex < 0 || lineIndex >= lines.size()) {
                throw new ConflictException("ligneIndex invalide: " + lineIndex);
            }
            LigneFacture line = lines.get(lineIndex);
            if (line == null || !productId.equals(trimToNull(line.getProduitId()))
                    || !unit.equals(trimToNull(line.getUnite()))) {
                throw new ConflictException("ligneIndex ne correspond pas au produit/unite demandes ("
                        + productId + "/" + unit + ")");
            }
            return line;
        }

        List<LigneFacture> matches = lines.stream()
                .filter(line -> line != null && productId.equals(trimToNull(line.getProduitId()))
                        && unit.equals(trimToNull(line.getUnite())))
                .toList();
        if (matches.isEmpty()) {
            throw new ConflictException("Ligne facture introuvable pour le produit " + productId + " et l'unite " + unit);
        }
        if (matches.size() > 1) {
            throw new ConflictException("Plusieurs lignes correspondent a " + productId + " / " + unit
                    + ". Renseigner ligneIndex.");
        }
        return matches.get(0);
    }

    private void assertCumulativeReturnWithinSoldQuantity(Facture invoice, LigneFacture line,
                                                          String productId, String unit,
                                                          BigDecimal incomingQuantity) {
        BigDecimal soldQuantity = positive(decimal(line.getQuantite()), "Quantite vendue sur la ligne");
        BigDecimal linePrice = safe(line.getPrixUnitaire());
        BigDecimal returnedQuantity = BigDecimal.ZERO;
        if (invoice.getHistoriqueRetours() != null) {
            for (RetourFacture returned : invoice.getHistoriqueRetours()) {
                if (!isActive(returned) || !productId.equals(trimToNull(returned.getProduitId()))
                        || !unit.equals(trimToNull(returned.getUnite()))
                        || safe(returned.getPrixUnitaire()).compareTo(linePrice) != 0) continue;
                returnedQuantity = returnedQuantity.add(positive(decimal(returned.getQuantite()), "Quantite retour"));
            }
        }
        BigDecimal total = returnedQuantity.add(incomingQuantity);
        if (total.compareTo(soldQuantity) > 0) {
            throw new ConflictException("Quantite retour invalide: cumul des retours (" + total.toPlainString()
                    + " " + unit + ") depasse la quantite vendue " + soldQuantity.toPlainString());
        }
    }

    private BigDecimal remainingTtcAfterActiveReturns(Facture invoice, BigDecimal incomingTtc) {
        BigDecimal returned = incomingTtc == null ? BigDecimal.ZERO : incomingTtc;
        if (invoice.getHistoriqueRetours() != null) {
            for (RetourFacture existing : invoice.getHistoriqueRetours()) {
                if (isActive(existing)) returned = returned.add(safe(existing.getMontantTtcRetour()));
            }
        }
        return safe(invoice.getMontantTTC()).subtract(returned).max(BigDecimal.ZERO);
    }

    private FactureStatus resolveFrozenSalesStatus(Facture invoice) {
        BigDecimal paid = safe(invoice.getMontantPaye());
        if (paid.compareTo(BigDecimal.ZERO) <= 0) return FactureStatus.VALIDEE;
        return paid.compareTo(remainingTtcAfterActiveReturns(invoice, BigDecimal.ZERO)) >= 0
                ? FactureStatus.PAYEE : FactureStatus.PARTIELLEMENT_PAYEE;
    }

    private RetourFacture resolveActiveReturn(Facture invoice, String returnId) {
        for (RetourFacture returned : invoice.getHistoriqueRetours()) {
            if (returned == null || !returnId.equals(trimToNull(returned.getId()))) continue;
            if (!isActive(returned)) throw new ConflictException("Retour deja annule : " + returnId);
            return returned;
        }
        throw new NotFoundException("Retour introuvable : " + returnId);
    }

    private String generateCreditNumber(Facture invoice, LocalDateTime now) {
        String number = trimToNull(invoice.getNumeroFacture());
        if (number == null) number = "FACTURE";
        String normalized = number.replaceAll("[\\\\/:\\\"*?<>|;=\\r\\n]", "_");
        if (normalized.length() > 160) normalized = normalized.substring(normalized.length() - 160);
        return "AV-" + normalized + "-" + now.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }

    private boolean isActive(RetourFacture returned) {
        return returned != null && !Boolean.FALSE.equals(returned.getActif());
    }

    private BigDecimal positive(BigDecimal value, String label) {
        if (value == null || value.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ConflictException(label + " invalide");
        }
        return value;
    }

    private BigDecimal decimal(Double value) {
        return value == null ? null : BigDecimal.valueOf(value);
    }

    private BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private String required(String value, String label) {
        String normalized = trimToNull(value);
        if (normalized == null) throw new ConflictException(label + " obligatoire");
        return normalized;
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String normalized = value.trim();
        return normalized.isEmpty() ? null : normalized;
    }

    public record CreatedReturn(String returnId, String productId, String unit, BigDecimal quantity,
                                String locationCode, String reason, BigDecimal creditAmount,
                                String creditNumber) {
    }

    public record CancelledReturn(String returnId, String productId, String unit, BigDecimal quantity,
                                  String locationCode, String reason) {
    }

}
