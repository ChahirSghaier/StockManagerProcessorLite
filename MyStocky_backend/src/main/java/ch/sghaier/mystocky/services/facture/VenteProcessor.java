package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockPort;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationUsagePolicy;
import ch.sghaier.mystocky.domain.location.MovementContext;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;

@Service
@RequiredArgsConstructor
public class VenteProcessor implements FactureProcessor {

    private final InvoiceStockPort invoiceStockPort;
    private final InvoiceTraceabilityService invoiceTraceabilityService;
    private final SalesStockLocationResolver salesStockLocationResolver;
    private final JpaStockLocationRepository stockLocationRepository;

    @Override
    public TypeFacture getType() {
        return TypeFacture.VENTE;
    }

    @Override
    public void process(Facture facture, String userId) {
        boolean hasStockLines = validateSaleLines(facture);
        applyStockExit(facture, userId, hasStockLines);
        facture.setStockExitProcessed(true);
        facture.marquerCommeValidee(userId);
    }

    @Override
    public void validateBeforePayment(Facture facture, String userId) {
        validateSaleLines(facture);
        facture.marquerCommeValidee(userId);
    }

    @Override
    public void applyStockAfterFirstPayment(Facture facture, String userId) {
        if (facture.isStockExitProcessed()) {
            return;
        }
        boolean hasStockLines = validateSaleLines(facture);
        applyStockExit(facture, userId, hasStockLines);
        facture.setStockExitProcessed(true);
    }

    private boolean validateSaleLines(Facture facture) {
        if (facture.getLignes() == null || facture.getLignes().isEmpty()) {
            throw new IllegalArgumentException("Une facture de vente doit contenir au moins une ligne");
        }

        int index = 0;
        boolean hasStockLines = false;

        for (LigneFacture ligne : facture.getLignes()) {
            index++;
            boolean isServiceLine = ligne.getServiceId() != null && !ligne.getServiceId().isBlank();
            String produitId = ligne.getProduitId() != null ? ligne.getProduitId().trim() : "";
            String unite = ligne.getUnite() != null ? ligne.getUnite().trim() : "";
            BigDecimal quantite = ligne.getQuantite() != null
                    ? BigDecimal.valueOf(ligne.getQuantite())
                    : BigDecimal.ZERO;

            if (!isServiceLine) {
                if (produitId.isBlank()) {
                    throw new IllegalArgumentException("Produit obligatoire pour la ligne " + index + " d'une facture de vente");
                }
                if (unite.isBlank()) {
                    throw new IllegalArgumentException("Unite obligatoire pour la ligne " + index + " d'une facture de vente");
                }
                if (quantite.compareTo(BigDecimal.ZERO) <= 0) {
                    throw new IllegalArgumentException("Quantite invalide pour la ligne " + index + " d'une facture de vente");
                }
                if (ligne.getSourcePurchaseInvoiceId() == null || ligne.getSourcePurchaseInvoiceId().isBlank()) {
                    String sourcePurchaseInvoiceId = invoiceTraceabilityService.resolveSourcePurchaseInvoiceId(ligne);
                    if (sourcePurchaseInvoiceId != null && !sourcePurchaseInvoiceId.isBlank()) {
                        ligne.setSourcePurchaseInvoiceId(sourcePurchaseInvoiceId);
                    }
                }

                String localisation = ligne.getLocalisation() != null ? ligne.getLocalisation().trim() : "";
                if (localisation.isBlank()) {
                    throw new IllegalStateException("Localisation manquante pour la ligne de vente (produitId=" + produitId + ")");
                }
                String resolvedCode = salesStockLocationResolver.resolveToStorageArea(localisation);
                ligne.setLocalisation(resolvedCode);
                StockLocationJpa location = stockLocationRepository.findByCode(resolvedCode)
                        .orElseThrow(() -> new IllegalStateException(
                                "Resolved location introuvable : " + resolvedCode + " (produitId=" + produitId + ")"));
                LocationUsagePolicy.validateForMovement(location, MovementContext.EXIT);
                hasStockLines = true;
            }
        }

        return hasStockLines;
    }

    private void applyStockExit(Facture facture, String userId, boolean hasStockLines) {
        if (hasStockLines) {
            invoiceStockPort.applyInvoiceStockSync(null, invoiceStockPort.snapshot(facture), userId);
        }
    }
}
