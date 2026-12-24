package ch.sghaier.mystocky.domain.invoice.integration.stock;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.services.facture.FactureStockState;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationUsagePolicy;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockExitRequest;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.services.produit.StockLocationSupport;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * InvoiceStockAdapter translates invoice-level changes into Stock RC2 commands.
 *
 * Responsibilities:
 * - aggregate identical (productId, location, unit) lines
 * - normalize units via UnitNormalizer
 * - build StockEntryRequest / StockExitRequest batches
 * - invoke StockWorkflowFacade.entryBatch(...) or .exitBatch(...)
 *
 * It must NOT access repositories, run stock calculations, or bypass the facade.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class InvoiceStockAdapter implements InvoiceStockPort {

    private final StockWorkflowFacade stockWorkflowFacade;
    private final DefaultLocationResolver defaultLocationResolver;
    private final SalesStockLocationResolver salesStockLocationResolver;
    private final JpaStockLocationRepository stockLocationRepository;

    @Override
    public FactureStockState snapshot(Facture facture) {
        if (facture == null) {
            return new FactureStockState(null, null, null, null, null, List.of());
        }
        return new FactureStockState(
                facture.getId(),
                facture.getNumeroFacture(),
                facture.getType(),
                facture.getNature(),
                facture.getStatut(),
                facture.getLignes() == null ? List.of() : facture.getLignes()
        );
    }

    @Override
    public void applyInvoiceStockSync(FactureStockState before, FactureStockState after, String userId) {
        // before may be null/empty for creation
        if (after == null) {
            return;
        }

        TypeFacture type = after.type();
        Map<Key, Double> aggBefore = aggregateLines(before == null ? List.of() : before.lignes(), type);
        Map<Key, Double> aggAfter = aggregateLines(after.lignes(), type);

        // Creation case: before invoiceId null -> use invoice type semantics (sale -> exit, purchase -> entry)
        boolean isCreation = before == null || before.invoiceId() == null;

        String invoiceNumber = after.invoiceNumber();
        String operationRef = after.invoiceId() != null ? after.invoiceId() : invoiceNumber;

        Map<Key, Boolean> union = new HashMap<>();
        aggBefore.keySet().forEach(k -> union.put(k, Boolean.TRUE));
        aggAfter.keySet().forEach(k -> union.put(k, Boolean.TRUE));

        List<StockEntryRequest> entries = new ArrayList<>();
        List<StockExitRequest> exits = new ArrayList<>();

        for (Key key : union.keySet()) {
            double beforeQty = aggBefore.getOrDefault(key, 0.0);
            double afterQty = aggAfter.getOrDefault(key, 0.0);
            double delta = afterQty - beforeQty;

            if (isCreation) {
                if (afterQty == 0d) {
                    continue;
                }
                if (TypeFacture.VENTE.equals(type)) {
                    exits.add(new StockExitRequest(
                            key.productId,
                            key.locationCode,
                            afterQty,
                            key.unit,
                            "invoice-sale",
                            operationRef,
                            "invoice:" + invoiceNumber + " user:" + userId
                    ));
                } else if (TypeFacture.ACHAT.equals(type)) {
                    entries.add(new StockEntryRequest(
                            key.productId,
                            key.locationCode,
                            afterQty,
                            key.unit,
                            "invoice-purchase",
                            operationRef,
                            "invoice:" + invoiceNumber + " user:" + userId
                    ));
                } else {
                    if (delta > 0d) {
                        entries.add(new StockEntryRequest(
                                key.productId,
                                key.locationCode,
                                delta,
                                key.unit,
                                "invoice-adjust",
                                operationRef,
                                "invoice:" + invoiceNumber + " user:" + userId
                        ));
                    } else if (delta < 0d) {
                        exits.add(new StockExitRequest(
                                key.productId,
                                key.locationCode,
                                Math.abs(delta),
                                key.unit,
                                "invoice-adjust",
                                operationRef,
                                "invoice:" + invoiceNumber + " user:" + userId
                        ));
                    }
                }
            } else {
                if (delta == 0d) {
                    continue;
                }
                if (TypeFacture.VENTE.equals(type)) {
                    if (delta > 0d) {
                        exits.add(new StockExitRequest(
                                key.productId,
                                key.locationCode,
                                delta,
                                key.unit,
                                "invoice-sale",
                                operationRef,
                                "invoice:" + invoiceNumber + " user:" + userId
                        ));
                    } else {
                        entries.add(new StockEntryRequest(
                                key.productId,
                                key.locationCode,
                                Math.abs(delta),
                                key.unit,
                                "invoice-sale-reversal",
                                operationRef,
                                "invoice:" + invoiceNumber + " user:" + userId
                        ));
                    }
                } else if (TypeFacture.ACHAT.equals(type)) {
                    if (delta > 0d) {
                        entries.add(new StockEntryRequest(
                                key.productId,
                                key.locationCode,
                                delta,
                                key.unit,
                                "invoice-purchase",
                                operationRef,
                                "invoice:" + invoiceNumber + " user:" + userId
                        ));
                    } else {
                        exits.add(new StockExitRequest(
                                key.productId,
                                key.locationCode,
                                Math.abs(delta),
                                key.unit,
                                "invoice-purchase-reversal",
                                operationRef,
                                "invoice:" + invoiceNumber + " user:" + userId
                        ));
                    }
                } else {
                    if (delta > 0d) {
                        entries.add(new StockEntryRequest(
                                key.productId,
                                key.locationCode,
                                delta,
                                key.unit,
                                "invoice-adjust",
                                operationRef,
                                "invoice:" + invoiceNumber + " user:" + userId
                        ));
                    } else {
                        exits.add(new StockExitRequest(
                                key.productId,
                                key.locationCode,
                                Math.abs(delta),
                                key.unit,
                                "invoice-adjust",
                                operationRef,
                                "invoice:" + invoiceNumber + " user:" + userId
                        ));
                    }
                }
            }
        }
        
        for (StockEntryRequest entry : entries) {
            stockWorkflowFacade.entry(entry);
        }
        for (StockExitRequest exit : exits) {
            stockWorkflowFacade.exit(exit);
        }
    }

    @Override
    public void applyCancellationStockSync(Facture facture, String userId) {
        if (facture == null) {
            return;
        }
        if (ch.sghaier.mystocky.entities.facture.FactureStatus.EN_ATTENTE.equals(facture.getStatut())) {
            return; // No stock was exited for a draft invoice
        }
        if (TypeFacture.VENTE.equals(facture.getType()) && !facture.isStockExitProcessed()) {
            return; // A validated but unpaid sale has not left stock yet
        }
        TypeFacture type = facture.getType();
        Map<Key, Double> agg = aggregateLines(facture.getLignes() == null ? List.of() : facture.getLignes(), type);
        String invoiceNumber = facture.getNumeroFacture();
        String operationRef = facture.getId() != null ? facture.getId() : invoiceNumber;

        List<StockEntryRequest> entries = new ArrayList<>();
        List<StockExitRequest> exits = new ArrayList<>();

        for (Map.Entry<Key, Double> e : agg.entrySet()) {
            Key key = e.getKey();
            double qty = e.getValue();
            if (qty == 0d) continue;
            if (TypeFacture.VENTE.equals(type)) {
                entries.add(new StockEntryRequest(
                        key.productId,
                        key.locationCode,
                        qty,
                        key.unit,
                        "invoice-cancellation",
                        operationRef,
                        "invoice-cancel:" + invoiceNumber + " user:" + userId
                ));
            } else if (TypeFacture.ACHAT.equals(type)) {
                exits.add(new StockExitRequest(
                        key.productId,
                        key.locationCode,
                        qty,
                        key.unit,
                        "invoice-cancellation",
                        operationRef,
                        "invoice-cancel:" + invoiceNumber + " user:" + userId
                ));
            } else {
                entries.add(new StockEntryRequest(
                        key.productId,
                        key.locationCode,
                        qty,
                        key.unit,
                        "invoice-cancellation",
                        operationRef,
                        "invoice-cancel:" + invoiceNumber + " user:" + userId
                ));
            }
        }
 
        for (StockEntryRequest entry : entries) {
            stockWorkflowFacade.entry(entry);
        }
        for (StockExitRequest exit : exits) {
            stockWorkflowFacade.exit(exit);
        }
    }

    private Map<Key, Double> aggregateLines(List<LigneFacture> lignes, TypeFacture type) {
        Map<Key, Double> map = new HashMap<>();
        if (lignes == null) return map;
        for (LigneFacture l : lignes) {
            if (l == null) continue;
            String productId = l.getProduitId();
            if (productId == null || productId.isBlank()) continue;
            String rawUnit = l.getUnite() != null && !l.getUnite().isBlank() ? l.getUnite() : l.getUniteBase();
            if (rawUnit == null || rawUnit.isBlank()) continue;
            String unit = UnitNormalizer.normalize(rawUnit);
            String location = l.getLocalisation() != null && !l.getLocalisation().isBlank() ? l.getLocalisation().trim() : "";
            if (location.isEmpty()) {
                if (TypeFacture.VENTE.equals(type)) {
                    throw new IllegalStateException("Localisation manquante pour la ligne de facture de vente (produitId=" + productId + ")");
                } else {
                    location = defaultLocationResolver.getDefaultLocationCode();
                    if (location == null || location.isBlank()) {
                        location = StockLocationSupport.getDefaultFallback();
                    }
                }
            }
            if (TypeFacture.VENTE.equals(type) && isUnusableStockLocation(location)) {
                location = salesStockLocationResolver.resolveToStorageArea(location);
                log.debug("Resolved non-stock location for sale line: productId={} -> location={}", productId, location);
            }
            double qty = 0d;
            if (l.getQuantiteBase() != null && l.getUniteBase() != null) {
                qty = l.getQuantiteBase();
                unit = UnitNormalizer.normalize(l.getUniteBase());
            } else if (l.getQuantite() != null) {
                qty = l.getQuantite();
            }
            Key k = new Key(productId.trim(), location.trim(), unit.trim());
            map.put(k, map.getOrDefault(k, 0d) + qty);
        }
        return map;
    }

    private boolean isUnusableStockLocation(String locationCode) {
        if (locationCode == null || locationCode.isBlank()) return true;
        return stockLocationRepository.findByCode(locationCode)
                .map(loc -> !LocationUsagePolicy.isOperationalLocation(loc))
                .orElse(true);
    }

    private record Key(String productId, String locationCode, String unit) {
        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (o == null || getClass() != o.getClass()) return false;
            Key key = (Key) o;
            return Objects.equals(productId, key.productId) && Objects.equals(locationCode, key.locationCode) && Objects.equals(unit, key.unit);
        }

        @Override
        public int hashCode() {
            return Objects.hash(productId, locationCode, unit);
        }
    }
}
