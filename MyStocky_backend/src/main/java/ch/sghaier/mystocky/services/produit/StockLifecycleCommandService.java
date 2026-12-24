package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.services.produit.IStockService.StockDecrementLine;
import ch.sghaier.mystocky.services.produit.IStockService.StockDeltaLine;
import ch.sghaier.mystocky.domain.entity.ProductUnitThresholdJpa;
import ch.sghaier.mystocky.domain.jparepo.ProductUnitThresholdRepository;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ch.sghaier.mystocky.services.produit.StockLocationSupport.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class StockLifecycleCommandService {


    private final StockDeltaCommandService stockDeltaCommandService;
    private final StockUnitConverter stockUnitConverter;
    private final StockThresholdPolicy thresholdPolicy;
    private final StockMetricsCalculator stockMetricsCalculator;
    private final CurrentUserProvider currentUserProvider;
    private final AgentDailySessionService dailySessionService;
    private final ProductJsonParser productJsonParser;
    private final ProductUnitThresholdRepository thresholdRepository;
    private final StockLocationGuard stockLocationGuard;

    private enum OperationType {
        IN,
        OUT,
        INITIALIZATION,
        TRANSFER
    }

    @Transactional
    public void initStock(ProductJpa jpa, CreateProduitRequest request) {
        if (request.getStock() == null || request.getStock().isEmpty()) {
            return;
        }

        Map<String, StockInfo> stock = productJsonParser.parseStock(jpa);

        request.getStock().forEach((unite, unitReq) -> {
            StockInfo info = StockInfo.fromRequest(unitReq);
            info.setUnite(unite);

            StockInfo existing = stock.get(unite);
            if (existing != null) {
                if (info.getQuantiteMin() == null) {
                    info.setQuantiteMin(existing.getQuantiteMin());
                }
                if (info.getQuantiteMax() == null) {
                    info.setQuantiteMax(existing.getQuantiteMax());
                }
                if (isBlank(info.getLocalisation())) {
                    info.setLocalisation(existing.getLocalisation());
                }
                if (isBlank(info.getNotes())) {
                    info.setNotes(existing.getNotes());
                }
                if (info.getQuantitesParLocalisation() == null || info.getQuantitesParLocalisation().isEmpty()) {
                    info.setQuantitesParLocalisation(existing.getQuantitesParLocalisation());
                }
            }

            info.setLocalisation(normalizeLocationCode(info.getLocalisation()));
            info.setQuantitesParLocalisation(LocationDisplayHelper.normalizeDistribution(info.getQuantitesParLocalisation()));
            stockLocationGuard.requireKnownLocation(info.getLocalisation());
            ensureLocationDistribution(info, info.getLocalisation());
            stockMetricsCalculator.updateStockPercentage(info);
            stock.put(unite, info);

            persistThreshold(jpa, unite, info.getQuantiteMin(), info.getQuantiteMax(), info.getNotes());

            StockMovementCommand initMovement = StockMovementCommand.builder()
                    .produitId(jpa.getId())
                    .sku(jpa.getSku())
                    .unite(unite)
                    .quantite(info.getQuantiteActuelle())
                    .type(MovementType.INITIALIZATION)
                    .localisationDestination(info.getLocalisation())
                    .build();
            stockDeltaCommandService.getStockWriteService().writeStockChange(initMovement);
        });

        jpa.setStatut(stockDeltaCommandService.recalculerStatutStock(jpa.getActif(), stock));
    }

    public void adjustStock(ProductJpa jpa, AdjustStockRequest request, String userId) {
        Map<String, StockInfo> stock = stockDeltaCommandService.loadStockWithBalances(jpa);

        String unite = trimToNull(request.getUnite());
        if (unite == null) {
            throw new IllegalArgumentException("Unite obligatoire pour la mise a jour de stock");
        }

        OperationType operationType = resolveOperationType(request);

        if (requiresAdminAuthorization() && !currentUserProvider.hasRole("ADMIN")) {
            if (operationType != OperationType.TRANSFER) {
                throw new IllegalStateException("Seul l'administrateur peut effectuer des ajustements administratifs (initialisation, entree, sortie)");
            }
            if (request.getQuantiteMin() != null || request.getQuantiteMax() != null) {
                throw new IllegalStateException("Seul l'administrateur peut gerer les seuils d'alerte");
            }
        }
        String resolvedUnit = resolveUnitForAdjust(jpa, request, unite, operationType);
        request.setUnite(resolvedUnit);
        request.setLocalisation(normalizeLocationCode(request.getLocalisation()));
        request.setDestination(normalizeLocationCode(request.getDestination()));
        stockLocationGuard.requireKnownLocation(request.getLocalisation());
        stockLocationGuard.requireKnownLocation(request.getDestination());

        StockInfo stockInfo = getOrCreateStockInfo(jpa, stock, request, operationType);
        BigDecimal oldQty = safe(stockInfo.getQuantiteActuelle());

        ensureLocationDistribution(stockInfo, request.getLocalisation());

        if (operationType == OperationType.TRANSFER) {
            applyTransfer(stockInfo, request);
            dailySessionService.recordStockTransfer(
                    userId,
                    "Produit " + jpa.getId()
                            + " | unite " + request.getUnite()
                            + " | source " + request.getLocalisation()
                            + " | destination " + request.getDestination()
            );
        } else {
            applyRegularDelta(stockInfo, request, operationType);
        }

        if (request.getQuantiteMin() != null) {
            stockInfo.setQuantiteMin(request.getQuantiteMin());
        }
        if (request.getQuantiteMax() != null) {
            stockInfo.setQuantiteMax(request.getQuantiteMax());
        }

        thresholdPolicy.validateBoundaries(stockInfo);
        stockMetricsCalculator.updateStockPercentage(stockInfo);

        if (!isBlank(request.getNotes())) {
            stockInfo.setNotes(request.getNotes());
        }

        stockInfo.setLastUpdate(LocalDateTime.now());

        BigDecimal newQty = safe(stockInfo.getQuantiteActuelle());
        if (oldQty.compareTo(newQty) != 0) {
            stockDeltaCommandService.notifyThresholdCrossing(jpa, stockInfo, oldQty, newQty, userId);
        }

        persistThreshold(jpa, stockInfo.getUnite(), stockInfo.getQuantiteMin(), stockInfo.getQuantiteMax(), stockInfo.getNotes());
        jpa.setStatut(stockDeltaCommandService.recalculerStatutStock(jpa.getActif(), stock));
        jpa.setDateModification(LocalDateTime.now());
        jpa.setModifieParUserId(userId);
    }

    public void decrementStock(String produitId, String unite, Double quantite, String userId) {
        BigDecimal decrement = quantite != null ? BigDecimal.valueOf(quantite) : null;
        stockDeltaCommandService.applyStockDeltaBatch(
                List.of(new StockDeltaLine(produitId, unite, decrement == null ? null : decrement.negate())),
                userId
        );
    }

    public void decrementStockBatch(List<StockDecrementLine> lines, String userId) {
        if (lines == null || lines.isEmpty()) {
            return;
        }

        List<StockDeltaLine> deltaLines = lines.stream()
                .map(line -> new StockDeltaLine(
                        line != null ? line.produitId() : null,
                        line != null ? line.unite() : null,
                        (line == null || line.quantite() == null) ? null : line.quantite().negate(),
                        line != null ? line.localisation() : null,
                        line != null ? line.origin() : null,
                        line != null ? line.referenceId() : null,
                        line != null ? line.referenceNumber() : null,
                        line != null ? line.factureType() : null,
                        line != null ? line.factureNature() : null,
                        line != null ? line.tvaApplicable() : null,
                        line != null ? line.tauxTva() : null,
                        line != null ? line.uniteSaisie() : null,
                        line != null ? line.quantiteSaisie() : null
                ))
                .toList();

        stockDeltaCommandService.applyStockDeltaBatch(deltaLines, userId);
    }

    private String resolveUnitForAdjust(ProductJpa jpa, AdjustStockRequest request, String requestedUnit, OperationType operationType) {
        String normalizedRequestedUnit = UnitNormalizer.normalize(requestedUnit);

        return stockUnitConverter.tryResolveToExistingStockUnit(ProductStockView.fromProductJpa(jpa), normalizedRequestedUnit)
                .map(resolved -> {
                    applyResolvedUnitConversion(request, resolved);
                    return resolved.resolvedUnit();
                })
                .orElseGet(() -> {
                    if (operationType != OperationType.IN && operationType != OperationType.INITIALIZATION) {
                        throw new NotFoundException(
                                "Unite non trouvee : " + requestedUnit + " pour le produit " + jpa.getId()
                                        + ". Unites disponibles: " + availableUnits(jpa)
                        );
                    }
                    return normalizedRequestedUnit;
                });
    }

    private void applyResolvedUnitConversion(AdjustStockRequest request, StockUnitConverter.ResolvedStockUnit resolvedUnit) {
        request.setUnite(resolvedUnit.resolvedUnit());
        request.setQuantiteDelta(resolvedUnit.convert(request.getQuantiteDelta()));
        request.setQuantiteTransfert(resolvedUnit.convert(request.getQuantiteTransfert()));
        request.setQuantiteMin(resolvedUnit.convert(request.getQuantiteMin()));
        request.setQuantiteMax(resolvedUnit.convert(request.getQuantiteMax()));
    }

    private String availableUnits(ProductJpa jpa) {
        return stockUnitConverter.availableUnits(ProductStockView.fromProductJpa(jpa));
    }

    private StockInfo getOrCreateStockInfo(ProductJpa jpa, Map<String, StockInfo> stock, AdjustStockRequest request, OperationType operationType) {
        StockInfo stockInfo = stock.get(request.getUnite());
        if (stockInfo != null) {
            return stockInfo;
        }

        if (operationType != OperationType.IN && operationType != OperationType.INITIALIZATION) {
            throw new NotFoundException(
                    "Unite non trouvee : " + request.getUnite() + " pour le produit " + jpa.getId()
                            + ". Unites disponibles: " + availableUnits(jpa)
            );
        }

        String initialLocation = firstNonBlankLocation(request.getLocalisation(), StockLocationSupport.getDefaultFallback());
        stockInfo = StockInfo.builder()
                .unite(request.getUnite())
                .quantiteActuelle(BigDecimal.ZERO)
                .localisation(initialLocation)
                .quantitesParLocalisation(new LinkedHashMap<>())
                .lastUpdate(LocalDateTime.now())
                .notes(request.getNotes())
                .build();
        stock.put(request.getUnite(), stockInfo);
        return stockInfo;
    }

    private OperationType resolveOperationType(AdjustStockRequest request) {
        String explicitType = trimToNull(request.getOperationType());
        if (explicitType != null) {
            String normalized = explicitType.toUpperCase();
            if ("IN".equals(normalized)) {
                return OperationType.IN;
            }
            if ("INITIALIZATION".equals(normalized) || "INITIALISATION".equals(normalized) || "INIT".equals(normalized)) {
                return OperationType.INITIALIZATION;
            }
            if ("OUT".equals(normalized)) {
                return OperationType.OUT;
            }
            if ("TRANSFER".equals(normalized)) {
                return OperationType.TRANSFER;
            }
            throw new IllegalArgumentException("Type d'operation invalide: " + explicitType);
        }

        if (!isBlank(request.getDestination())) {
            return OperationType.TRANSFER;
        }

        if (request.getQuantiteTransfert() != null && request.getQuantiteTransfert().compareTo(BigDecimal.ZERO) > 0) {
            return OperationType.TRANSFER;
        }

        BigDecimal delta = request.getQuantiteDelta();
        if (delta == null || delta.compareTo(BigDecimal.ZERO) == 0) {
            throw new IllegalArgumentException("Delta stock obligatoire pour IN/OUT");
        }
        return delta.compareTo(BigDecimal.ZERO) > 0 ? OperationType.IN : OperationType.OUT;
    }

    private void applyRegularDelta(StockInfo stock, AdjustStockRequest request, OperationType operationType) {
        BigDecimal delta = request.getQuantiteDelta();
        if (delta == null || delta.compareTo(BigDecimal.ZERO) == 0) {
            throw new IllegalArgumentException("quantiteDelta obligatoire pour une operation IN/OUT");
        }

        if (operationType == OperationType.IN) {
            delta = delta.abs();
        } else if (operationType == OperationType.OUT) {
            delta = delta.abs().negate();
        }

        String location = resolveLocationForDelta(stock, request.getLocalisation(), delta);
        if (delta.compareTo(BigDecimal.ZERO) < 0) {
            consumeFromLocation(stock, location, delta.abs());
        } else {
            addToLocation(stock, location, delta);
        }
    }

    private void applyTransfer(StockInfo stock, AdjustStockRequest request) {
        String destination = normalizeLocationCode(request.getDestination());
        if (destination == null) {
            throw new IllegalArgumentException("Destination obligatoire pour un transfert de stock");
        }

        String source = resolveTransferSource(stock, request.getLocalisation(), destination);
        if (source.equals(destination)) {
            throw new IllegalArgumentException("La destination doit etre differente de la localisation source");
        }

        BigDecimal qtyToTransfer = resolveTransferQuantity(stock, request, source);
        if (qtyToTransfer.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Quantite de transfert invalide");
        }

        consumeFromLocation(stock, source, qtyToTransfer);
        addToLocation(stock, destination, qtyToTransfer);
        stock.setLocalisation(choosePrimaryLocation(stock, destination));
    }

    private boolean requiresAdminAuthorization() {
        return currentUserProvider != null && currentUserProvider.hasAuthenticatedUser();
    }

    private void persistThreshold(ProductJpa jpa, String unit, BigDecimal quantiteMin, BigDecimal quantiteMax, String notes) {
        if (quantiteMin == null && quantiteMax == null && notes == null) return;
        ProductUnitThresholdJpa threshold = thresholdRepository
                .findByProduct_IdAndUnit(jpa.getId(), unit)
                .orElseGet(() -> {
                    ProductUnitThresholdJpa t = new ProductUnitThresholdJpa();
                    t.setProduct(jpa);
                    t.setUnit(unit);
                    t.setCreatedAt(LocalDateTime.now());
                    return t;
                });
        threshold.setQuantiteMin(quantiteMin);
        threshold.setQuantiteMax(quantiteMax);
        threshold.setNotes(notes);
        threshold.setUpdatedAt(LocalDateTime.now());
        thresholdRepository.save(threshold);
    }
}
