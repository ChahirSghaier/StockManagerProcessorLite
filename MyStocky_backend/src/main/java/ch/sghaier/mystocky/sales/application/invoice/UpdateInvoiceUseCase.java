package ch.sghaier.mystocky.sales.application.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.ExactInvoiceCostSnapshot;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import ch.sghaier.mystocky.sales.api.InvoiceMutationSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceMutationPolicy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
public class UpdateInvoiceUseCase {
    private final InvoiceRepositoryPort invoices;
    private final InvoiceMutationSupportPort support;
    private final InvoiceSignaturePort signature;

    public UpdateInvoiceUseCase(InvoiceRepositoryPort invoices, InvoiceMutationSupportPort support,
                                InvoiceSignaturePort signature) {
        this.invoices = invoices;
        this.support = support;
        this.signature = signature;
    }

    @Transactional
    public Facture execute(UpdateInvoiceCommand command) {
        if (command == null || command.invoiceId() == null || command.changes() == null) {
            throw new IllegalArgumentException("Requete facture obligatoire");
        }
        Facture current = invoices.findById(command.invoiceId())
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + command.invoiceId()));
        InvoiceMutationPolicy.assertEditable(current);
        Facture changes = command.changes();
        support.resolveCustomer(changes);
        InvoiceMutationPolicy.validateDraft(changes);
        String number = support.resolveNumberForUpdate(
                current, changes.getType(), changes.getDateEmission(), changes.getNumeroFacture());
        invoices.findByNumeroFactureIgnoreCase(number)
                .filter(existing -> !current.getId().equals(existing.getId()))
                .ifPresent(existing -> { throw new ConflictException("Numero de facture deja utilise : " + number); });

        current.setNumeroFacture(number);
        current.setVendeur(changes.getVendeur());
        current.setAcheteur(changes.getAcheteur());
        current.setDateEmission(changes.getDateEmission());
        current.setAgentId(command.actorId());
        current.setType(changes.getType());
        if (changes.getDocumentScanne() != null) current.setDocumentScanne(changes.getDocumentScanne());
        current.setFournisseurId(changes.getFournisseurId());
        current.setFournisseur(changes.getFournisseur());
        if (command.linesSpecified()) {
            List<LigneFacture> requestedLines = changes.getLignes() != null
                    ? changes.getLignes()
                    : List.of();
            Map<Long, LigneFacture> existingLinesById = new HashMap<>();
            if (current.getLignes() != null) {
                for (LigneFacture existing : current.getLignes()) {
                    if (existing != null && existing.getId() != null) {
                        existingLinesById.put(existing.getId(), existing);
                    }
                }
            }

            Set<Long> submittedIds = new HashSet<>();
            Map<Long, HistoricalCostSnapshot> historicalCostById = new HashMap<>();
            for (LigneFacture requested : requestedLines) {
                if (requested == null) {
                    throw new IllegalArgumentException("Ligne de facture invalide");
                }
                Long lineId = requested.getId();
                if (lineId == null) {
                    continue;
                }
                if (!submittedIds.add(lineId)) {
                    throw new ConflictException("Identifiant de ligne dupliqué dans la facture");
                }
                LigneFacture existing = existingLinesById.get(lineId);
                if (existing == null) {
                    throw new ConflictException("La ligne ne fait pas partie de cette facture");
                }
                historicalCostById.put(lineId, new HistoricalCostSnapshot(
                        existing.getCoutUnitaireHT(), existing.getCoutTotalHT(), existing.getQuantite(),
                        existing.getExactCostSnapshot()));
            }

            current.setLignes(requestedLines);
            support.enrichLines(requestedLines, current.getCurrencyCode());
            for (LigneFacture requested : requestedLines) {
                if (requested.getId() == null) continue;
                restoreHistoricalCostSnapshot(historicalCostById.get(requested.getId()), requested);
            }
        }
        support.resolveSupplier(current, changes.getFournisseurId());
        support.prepareRequest(current, command.amountHt(), command.tax(), command.amountTtc());
        support.refreshNature(current);
        signature.refresh(current, command.actorId(), "FACTURE_WORKFLOW");
        return invoices.save(current);
    }

    private void restoreHistoricalCostSnapshot(HistoricalCostSnapshot snapshot, LigneFacture requested) {
        if (snapshot == null) return;
        requested.setCoutUnitaireHT(snapshot.unitCost());
        if (snapshot.exactSnapshot() != null) {
            restoreExactMoneySnapshot(snapshot, requested);
            return;
        }
        if (Objects.equals(snapshot.quantity(), requested.getQuantite()) || snapshot.unitCost() == null) {
            requested.setCoutTotalHT(snapshot.totalCost());
            return;
        }
        Double baseQuantity = requested.getQuantiteBase();
        Double quantityToCost = baseQuantity != null ? baseQuantity : requested.getQuantite();
        if (quantityToCost == null || !Double.isFinite(quantityToCost)) {
            requested.setCoutTotalHT(snapshot.totalCost());
            return;
        }
        requested.setCoutTotalHT(snapshot.unitCost()
                .multiply(BigDecimal.valueOf(quantityToCost))
                .setScale(3, RoundingMode.HALF_UP));
    }

    private void restoreExactMoneySnapshot(HistoricalCostSnapshot snapshot, LigneFacture requested) {
        ExactInvoiceCostSnapshot exact = snapshot.exactSnapshot();
        if (Objects.equals(snapshot.quantity(), requested.getQuantite())) {
            requested.setExactCostSnapshot(exact);
            requested.setCoutUnitaireHT(exact.unitCost().amount());
            requested.setCoutTotalHT(exact.totalCost().amount());
            return;
        }

        Double baseQuantity = requested.getQuantiteBase();
        Double quantityToCost = baseQuantity != null ? baseQuantity : requested.getQuantite();
        if (quantityToCost == null || !Double.isFinite(quantityToCost)) {
            requested.setExactCostSnapshot(exact);
            requested.setCoutUnitaireHT(exact.unitCost().amount());
            requested.setCoutTotalHT(exact.totalCost().amount());
            return;
        }

        int scale = CurrencyScalePolicy.v1().scaleFor(exact.unitCost().currency());
        BigDecimal totalAmount;
        try {
            totalAmount = exact.unitCost().amount()
                    .multiply(BigDecimal.valueOf(quantityToCost))
                    .setScale(scale, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw new IllegalArgumentException(
                    "La quantité ne permet pas de recalculer exactement le snapshot de coût Money v2", exception);
        }
        Money totalCost = new Money(totalAmount, exact.unitCost().currency(), PriceBasis.HT);
        ExactInvoiceCostSnapshot updated = exact.withTotalCost(totalCost);
        requested.setExactCostSnapshot(updated);
        requested.setCoutUnitaireHT(updated.unitCost().amount());
        requested.setCoutTotalHT(updated.totalCost().amount());
    }

    private record HistoricalCostSnapshot(
            BigDecimal unitCost,
            BigDecimal totalCost,
            Double quantity,
            ExactInvoiceCostSnapshot exactSnapshot
    ) {}
}
