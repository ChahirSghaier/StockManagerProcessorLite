package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceReturnLocationPort;
import ch.sghaier.mystocky.sales.api.InvoiceReturnStockPort;
import ch.sghaier.mystocky.sales.api.PurchaseInvoiceReturnPersistencePort;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PurchaseInvoiceReturnService {
    private final InvoiceRepositoryPort invoices;
    private final PurchaseInvoiceReturnPersistencePort returns;
    private final InvoiceReturnStockPort stock;
    private final InvoiceReturnLocationPort locations;

    public PurchaseInvoiceReturnService(InvoiceRepositoryPort invoices,
                                        PurchaseInvoiceReturnPersistencePort returns,
                                        InvoiceReturnStockPort stock,
                                        InvoiceReturnLocationPort locations) {
        this.invoices = invoices;
        this.returns = returns;
        this.stock = stock;
        this.locations = locations;
    }

    @Transactional
    public Facture create(CreateInvoiceReturnCommand command) {
        Facture invoice = loadPurchaseInvoice(command.invoiceId());
        String returnId = required(command.idempotencyKey(), "Clé d'idempotence obligatoire pour un retour fournisseur");
        if (returnId.length() > 100) throw new ConflictException("Clé d'idempotence trop longue");

        String productId = required(command.productId(), "Produit retour");
        String unit = required(command.unit(), "Unite retour");
        BigDecimal quantity = positive(command.quantity());
        ResolvedLine resolved = resolveLine(invoice, productId, unit, command.lineIndex());
        String requestedLocation = trim(command.locationCode());
        if (requestedLocation == null) requestedLocation = trim(resolved.line().getLocalisation());
        if (requestedLocation == null) {
            throw new ConflictException("Emplacement obligatoire pour le retour fournisseur");
        }
        String location = locations.resolveCancellationLocation(requestedLocation);

        var previous = returns.find(invoice.getId(), returnId);
        if (previous.isPresent()) {
            assertSameOperation(previous.get(), resolved.index(), productId, unit, quantity, location,
                    trim(command.reason()));
            return loadInvoice(command.invoiceId());
        }

        BigDecimal alreadyReturned = activeReturnedQuantity(invoice, resolved.index(), productId, unit);
        BigDecimal lineQuantity = positive(quantity(resolved.line().getQuantite()));
        if (alreadyReturned.add(quantity).compareTo(lineQuantity) > 0) {
            throw new ConflictException("Quantité retournée supérieure à la quantité facturée disponible");
        }

        String movementId = stock.writeExit(productId, location, quantity.doubleValue(), unit, "RETURN",
                returnId, "supplier-return: invoice:" + invoice.getNumeroFacture() + " user:" + command.actorId());
        RetourFacture returned = RetourFacture.builder()
                .id(returnId)
                .ligneIndex(resolved.index())
                .stockMovementId(movementId)
                .produitId(productId)
                .nomProduit(resolved.line().getNomProduit())
                .unite(unit)
                .quantite(quantity.doubleValue())
                .localisation(location)
                .motif(trim(command.reason()))
                .userId(command.actorId())
                .dateRetour(LocalDateTime.now())
                .actif(Boolean.TRUE)
                .build();
        returns.save(invoice.getId(), returned);
        return loadInvoice(command.invoiceId());
    }

    @Transactional
    public Facture cancel(CancelInvoiceReturnCommand command) {
        Facture invoice = loadPurchaseInvoice(command.invoiceId());
        String returnId = required(command.returnId(), "Identifiant retour obligatoire");
        RetourFacture returned = returns.find(invoice.getId(), returnId)
                .orElseThrow(() -> new NotFoundException("Retour introuvable : " + returnId));
        if (Boolean.FALSE.equals(returned.getActif())) return loadInvoice(command.invoiceId());
        if (trim(returned.getStockMovementId()) == null) {
            throw new ConflictException("Impossible d'annuler : le mouvement de sortie d'origine n'est pas tracé");
        }

        String reason = required(command.reason(), "Motif d'annulation obligatoire");
        String location = locations.resolveCancellationLocation(
                required(returned.getLocalisation(), "Emplacement du retour introuvable"));
        BigDecimal returnQuantity = positive(quantity(returned.getQuantite()));
        String movementId = stock.writeEntry(returned.getProduitId(), location, returnQuantity.doubleValue(),
                returned.getUnite(), "RETURN_CANCELLATION", returnId,
                "supplier-return-cancel: invoice:" + invoice.getNumeroFacture() + " user:" + command.actorId());
        returns.cancel(invoice.getId(), returnId, command.actorId(), reason, movementId);
        return loadInvoice(command.invoiceId());
    }

    private Facture loadPurchaseInvoice(String invoiceId) {
        Facture invoice = loadInvoice(invoiceId);
        if (invoice.getType() == null || !"ACHAT".equals(invoice.getType().name())) {
            throw new ConflictException("Le retour fournisseur exige une facture d'achat");
        }
        if (FactureStatus.ANNULEE.equals(invoice.getStatut()) || FactureStatus.EN_ATTENTE.equals(invoice.getStatut())) {
            throw new ConflictException("La facture doit être validée pour enregistrer un retour fournisseur");
        }
        return invoice;
    }

    private Facture loadInvoice(String invoiceId) {
        return invoices.findById(invoiceId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + invoiceId));
    }

    private ResolvedLine resolveLine(Facture invoice, String productId, String unit, Integer lineIndex) {
        List<LigneFacture> lines = invoice.getLignes() == null ? List.of() : invoice.getLignes();
        if (lineIndex != null) {
            if (lineIndex < 0 || lineIndex >= lines.size()) throw new ConflictException("ligneIndex invalide");
            LigneFacture line = lines.get(lineIndex);
            if (line == null || !productId.equals(trim(line.getProduitId())) || !unit.equals(trim(line.getUnite()))) {
                throw new ConflictException("ligneIndex ne correspond pas au produit/unité demandés");
            }
            return new ResolvedLine(lineIndex, line);
        }
        List<ResolvedLine> matches = new java.util.ArrayList<>();
        for (int i = 0; i < lines.size(); i++) {
            LigneFacture line = lines.get(i);
            if (line != null && productId.equals(trim(line.getProduitId())) && unit.equals(trim(line.getUnite()))) {
                matches.add(new ResolvedLine(i, line));
            }
        }
        if (matches.isEmpty()) throw new ConflictException("Ligne facture introuvable pour le produit demandé");
        if (matches.size() > 1) throw new ConflictException("ligneIndex obligatoire pour les lignes produit dupliquées");
        return matches.get(0);
    }

    private BigDecimal activeReturnedQuantity(Facture invoice, int lineIndex, String productId, String unit) {
        if (invoice.getHistoriqueRetours() == null) return BigDecimal.ZERO;
        return invoice.getHistoriqueRetours().stream()
                .filter(returned -> !Boolean.FALSE.equals(returned.getActif()))
                .filter(returned -> returned.getLigneIndex() != null
                        ? returned.getLigneIndex() == lineIndex
                        : productId.equals(trim(returned.getProduitId()))
                        && unit.equals(trim(returned.getUnite())))
                .map(returned -> BigDecimal.valueOf(returned.getQuantite()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private void assertSameOperation(RetourFacture previous, int lineIndex, String productId, String unit,
                                     BigDecimal quantity, String location, String reason) {
        boolean same = Objects.equals(previous.getLigneIndex(), lineIndex)
                && Objects.equals(previous.getProduitId(), productId)
                && Objects.equals(previous.getUnite(), unit)
                && previous.getQuantite() != null
                && BigDecimal.valueOf(previous.getQuantite()).compareTo(quantity) == 0
                && Objects.equals(previous.getLocalisation(), location)
                && Objects.equals(trim(previous.getMotif()), reason);
        if (!same) throw new ConflictException("Clé d'idempotence déjà utilisée pour un autre retour");
    }

    private BigDecimal positive(BigDecimal value) {
        if (value == null || value.signum() <= 0) throw new ConflictException("Quantité retour invalide");
        return value;
    }

    private BigDecimal quantity(Double value) {
        if (value == null) throw new ConflictException("Quantité retour invalide");
        return BigDecimal.valueOf(value);
    }

    private String required(String value, String message) {
        String normalized = trim(value);
        if (normalized == null) throw new ConflictException(message);
        return normalized;
    }

    private String trim(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private record ResolvedLine(int index, LigneFacture line) {}
}
