package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.ProductUnitThresholdRepository;
import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.services.StockMovementFactory;
import ch.sghaier.mystocky.services.StockWriteService;
import ch.sghaier.mystocky.services.produit.IStockService.StockDeltaLine;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import static ch.sghaier.mystocky.services.produit.StockLocationSupport.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class StockDeltaCommandService {

    private final JpaProductRepository jpaProductRepository;
    private final JpaStockBalanceRepository stockBalanceRepository;
    private final StockWriteService stockWriteService;
    private final StockThresholdPolicy thresholdPolicy;
    private final StockMetricsCalculator stockMetricsCalculator;
    private final StockUnitConverter stockUnitConverter;
    private final ProductJsonParser productJsonParser;
    private final NotificationService notificationService;
    private final ProductUnitThresholdRepository thresholdRepository;
    private final StockLocationGuard stockLocationGuard;

    private record StockDeltaAggregationKey(
            String produitId,
            String unite,
            String localisation,
            String origin,
            String referenceId,
            String referenceNumber,
            String factureType,
            String factureNature,
            Boolean tvaApplicable,
            BigDecimal tauxTva
    ) {
    }

    @Transactional
    public void applyStockDeltaBatch(List<StockDeltaLine> lines, String userId) {
        applyStockDeltaBatchInternal(lines, userId, false);
    }

    @Transactional
    public List<String> applyStockDeltaBatchAndReturnMovementIds(List<StockDeltaLine> lines, String userId) {
        return applyStockDeltaBatchInternal(lines, userId, true);
    }

    private List<String> applyStockDeltaBatchInternal(List<StockDeltaLine> lines, String userId,
                                                       boolean failOnWriteError) {
        if (lines == null || lines.isEmpty()) {
            return List.of();
        }

        List<StockDeltaLine> sanitizedLines = lines.stream()
                .map(this::sanitizeDeltaLine)
                .toList();

        Set<String> productIds = sanitizedLines.stream()
                .map(StockDeltaLine::produitId)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        productIds.stream().sorted().forEach(jpaProductRepository::lockProductRowForUpdate);
        Map<String, ProductJpa> jpasById = loadProductJpasByIds(productIds);
        Map<String, Map<String, StockInfo>> stockByProductId = new java.util.HashMap<>();
        for (ProductJpa jpa : jpasById.values()) {
            stockByProductId.put(jpa.getId(), loadStockWithBalances(jpa));
        }
        List<StockDeltaLine> resolvedLines = resolveLineUnitsAgainstProductStock(sanitizedLines, jpasById);

        Map<StockDeltaAggregationKey, StockDeltaLine> aggregated = new LinkedHashMap<>();
        for (StockDeltaLine line : resolvedLines) {
            StockDeltaAggregationKey key = new StockDeltaAggregationKey(
                    line.produitId(),
                    line.unite(),
                    line.localisation(),
                    line.origin(),
                    line.referenceId(),
                    line.referenceNumber(),
                    line.factureType(),
                    line.factureNature(),
                    line.tvaApplicable(),
                    line.tauxTva()
            );
            StockDeltaLine existing = aggregated.get(key);
            if (existing == null) {
                aggregated.put(key, line);
            } else {
                aggregated.put(key, new StockDeltaLine(
                        existing.produitId(),
                        existing.unite(),
                        existing.quantiteDelta().add(line.quantiteDelta()),
                        existing.localisation(),
                        existing.origin(),
                        existing.referenceId(),
                        existing.referenceNumber(),
                        existing.factureType(),
                        existing.factureNature(),
                        existing.tvaApplicable(),
                        existing.tauxTva(),
                        existing.uniteSaisie(),
                        existing.quantiteSaisie()
                ));
            }
        }

        List<StockDeltaLine> effectiveLines = aggregated.values().stream()
                .filter(line -> line.quantiteDelta().compareTo(BigDecimal.ZERO) != 0)
                .toList();

        if (effectiveLines.isEmpty()) {
            return List.of();
        }

        for (StockDeltaLine line : effectiveLines) {
            stockLocationGuard.requireKnownLocation(line.localisation());
            ProductJpa jpa = jpasById.get(line.produitId());
            Map<String, StockInfo> stock = stockByProductId.get(jpa.getId());

            StockInfo stockInfo = stock.get(line.unite());
            if (stockInfo == null) {
                if (line.quantiteDelta().compareTo(BigDecimal.ZERO) > 0) {
                    continue;
                }
                throw new NotFoundException("Unite non trouvee : " + line.unite() + " pour le produit " + line.produitId());
            }

            BigDecimal currentQty = safe(stockInfo.getQuantiteActuelle());
            BigDecimal newQty = currentQty.add(line.quantiteDelta());
            if (newQty.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalStateException(
                        "Stock insuffisant pour le produit " + line.produitId()
                                + " unite " + line.unite()
                                + " (disponible=" + currentQty + ", delta=" + line.quantiteDelta() + ")"
                );
            }
        }

        List<StockMovementCommand> movementsToSave = new ArrayList<>();

        for (StockDeltaLine line : effectiveLines) {
            ProductJpa jpa = jpasById.get(line.produitId());
            Map<String, StockInfo> stock = stockByProductId.get(jpa.getId());
            StockInfo stockInfo = stock.get(line.unite());
            if (stockInfo == null) {
                stockInfo = createStockInfoForPositiveDelta(stock, line);
            }

            BigDecimal oldQty = safe(stockInfo.getQuantiteActuelle());
            ensureLocationDistribution(stockInfo, stockInfo.getLocalisation());
            String oldPrimaryLocation = trimToNull(stockInfo.getLocalisation());
            String effectiveLocation;

            BigDecimal delta = line.quantiteDelta();
            if (delta.compareTo(BigDecimal.ZERO) < 0) {
                effectiveLocation = resolveLocationForDelta(stockInfo, line.localisation(), delta);
                consumeFromLocation(stockInfo, effectiveLocation, delta.abs());
            } else {
                effectiveLocation = firstNonBlankLocation(line.localisation(), stockInfo.getLocalisation(), StockLocationSupport.getDefaultFallback());
                addToLocation(stockInfo, effectiveLocation, delta);
            }

            String newPrimaryLocation = trimToNull(stockInfo.getLocalisation());
            BigDecimal newQty = safe(stockInfo.getQuantiteActuelle());
            thresholdPolicy.validateBoundaries(stockInfo);
            stockMetricsCalculator.updateStockPercentage(stockInfo);
            stockInfo.setLastUpdate(LocalDateTime.now());
            notifyThresholdCrossing(jpa, stockInfo, oldQty, newQty, userId);

            jpa.setStatut(recalculerStatutStock(jpa.getActif(), stock));
            jpa.setDateModification(LocalDateTime.now());
            jpa.setModifieParUserId(userId);

            movementsToSave.add(StockMovementFactory.fromDelta(jpa, line, oldPrimaryLocation, newPrimaryLocation, effectiveLocation, userId));
        }

        List<String> movementIds = new ArrayList<>(movementsToSave.size());
        for (StockMovementCommand movement : movementsToSave) {
            try {
                if (failOnWriteError) {
                    String movementId = stockWriteService.writeStockChangeAndGetMovementId(movement);
                    if (movementId != null) movementIds.add(movementId);
                } else {
                    stockWriteService.writeStockChange(movement);
                }
            } catch (Exception e) {
                if (failOnWriteError) throw e;
                log.warn("StockMovementCommand JPA write failed (dual-write): {}", e.getMessage());
            }
        }
        return List.copyOf(movementIds);
    }

    Map<String, StockInfo> loadStockWithBalances(ProductJpa jpa) {
        return productJsonParser.parseStock(jpa);
    }

    String recalculerStatutStock(Boolean actif, Map<String, StockInfo> stock) {
        if (!Boolean.TRUE.equals(actif)) {
            return "DESACTIVE";
        }
        if (stock == null || stock.isEmpty()) {
            return "RUPTURE";
        }
        boolean hasStock = false;
        for (StockInfo info : stock.values()) {
            if (info != null && info.getQuantiteActuelle() != null && info.getQuantiteActuelle().compareTo(BigDecimal.ZERO) > 0) {
                hasStock = true;
                break;
            }
        }
        return hasStock ? "EN_STOCK" : "RUPTURE";
    }

    void notifyThresholdCrossing(
            ProductJpa jpa,
            StockInfo stock,
            BigDecimal oldQty,
            BigDecimal newQty,
            String userId
    ) {
        var crossing = thresholdPolicy.detectMinCrossing(stock, oldQty, newQty);
        if (crossing == ch.sghaier.mystocky.services.produit.StockThresholdPolicy.ThresholdCrossing.BELOW_MIN_REACHED) {
            log.warn(
                    "ALERTE_STOCK_MIN franchi | produitId={} sku={} unite={} quantite={} min={}",
                    jpa.getId(), jpa.getSku(), stock.getUnite(), newQty, stock.getQuantiteMin()
            );
            notificationService.createStockMinReachedAlert(
                    userId,
                    jpa.getId(),
                    jpa.getSku(),
                    stock.getUnite(),
                    stock.getLocalisation(),
                    "Le stock est passe sous le minimum (" + newQty + " <= " + stock.getQuantiteMin() + ")"
            );
        } else if (crossing == ch.sghaier.mystocky.services.produit.StockThresholdPolicy.ThresholdCrossing.ABOVE_MIN_RECOVERED) {
            log.info(
                    "INFO_STOCK_MIN retabli | produitId={} sku={} unite={} quantite={} min={}",
                    jpa.getId(), jpa.getSku(), stock.getUnite(), newQty, stock.getQuantiteMin()
            );
            notificationService.createStockMinRecoveredAlert(
                    userId,
                    jpa.getId(),
                    jpa.getSku(),
                    stock.getUnite(),
                    stock.getLocalisation(),
                    "Le stock est remonte au-dessus du minimum (" + newQty + " > " + stock.getQuantiteMin() + ")"
            );
        }
    }

    private List<StockDeltaLine> resolveLineUnitsAgainstProductStock(
            List<StockDeltaLine> lines,
            Map<String, ProductJpa> jpasById
    ) {
        List<StockDeltaLine> resolvedLines = new ArrayList<>(lines.size());
        for (StockDeltaLine line : lines) {
            ProductJpa jpa = jpasById.get(line.produitId());
            try {
                StockUnitConverter.ResolvedStockUnit resolvedUnit = stockUnitConverter
                        .resolveToExistingStockUnitOrThrow(ProductStockView.fromProductJpa(jpa), line.unite());
                BigDecimal convertedDelta = resolvedUnit.convert(line.quantiteDelta());
                String uniteSaisie = line.uniteSaisie() != null ? line.uniteSaisie() : line.unite();
                BigDecimal quantiteSaisie = line.quantiteSaisie() != null ? line.quantiteSaisie() : line.quantiteDelta();
                resolvedLines.add(new StockDeltaLine(
                        line.produitId(),
                        resolvedUnit.resolvedUnit(),
                        convertedDelta,
                        line.localisation(),
                        line.origin(),
                        line.referenceId(),
                        line.referenceNumber(),
                        line.factureType(),
                        line.factureNature(),
                        line.tvaApplicable(),
                        line.tauxTva(),
                        uniteSaisie,
                        quantiteSaisie
                ));
            } catch (NotFoundException ex) {
                if (line.quantiteDelta() == null || line.quantiteDelta().compareTo(BigDecimal.ZERO) <= 0) {
                    throw ex;
                }
                resolvedLines.add(new StockDeltaLine(
                        line.produitId(),
                        UnitNormalizer.normalize(line.unite()),
                        line.quantiteDelta(),
                        line.localisation(),
                        line.origin(),
                        line.referenceId(),
                        line.referenceNumber(),
                        line.factureType(),
                        line.factureNature(),
                        line.tvaApplicable(),
                        line.tauxTva(),
                        line.uniteSaisie(),
                        line.quantiteSaisie()
                ));
            }
        }
        return resolvedLines;
    }

    private StockInfo createStockInfoForPositiveDelta(Map<String, StockInfo> stock, StockDeltaLine line) {
        String initialLocation = firstNonBlankLocation(line.localisation(), StockLocationSupport.getDefaultFallback());
        StockInfo stockInfo = StockInfo.builder()
                .unite(line.unite())
                .quantiteActuelle(BigDecimal.ZERO)
                .localisation(initialLocation)
                .quantitesParLocalisation(new LinkedHashMap<>())
                .lastUpdate(LocalDateTime.now())
                .build();
        stock.put(line.unite(), stockInfo);
        return stockInfo;
    }

    private StockDeltaLine sanitizeDeltaLine(StockDeltaLine line) {
        if (line == null) {
            throw new IllegalArgumentException("Ligne de delta stock invalide");
        }

        String produitId = line.produitId() != null ? line.produitId().trim() : "";
        String unite = line.unite() != null ? line.unite().trim() : "";
        BigDecimal delta = line.quantiteDelta();

        if (produitId.isBlank()) {
            throw new IllegalArgumentException("Produit obligatoire pour la mise a jour de stock");
        }
        if (unite.isBlank()) {
            throw new IllegalArgumentException("Unite obligatoire pour la mise a jour de stock");
        }
        if (delta == null || delta.compareTo(BigDecimal.ZERO) == 0) {
            throw new IllegalArgumentException("Delta stock invalide pour le produit " + produitId);
        }

        return new StockDeltaLine(
                produitId,
                unite,
                delta,
                normalizeLocationCode(line.localisation()),
                trimToNull(line.origin()),
                trimToNull(line.referenceId()),
                trimToNull(line.referenceNumber()),
                trimToNull(line.factureType()),
                trimToNull(line.factureNature()),
                line.tvaApplicable(),
                line.tauxTva(),
                line.uniteSaisie(),
                line.quantiteSaisie()
        );
    }

    public StockWriteService getStockWriteService() {
        return stockWriteService;
    }

    private Map<String, ProductJpa> loadProductJpasByIds(Set<String> productIds) {
        List<ProductJpa> jpas = jpaProductRepository.findAllById(productIds);
        Map<String, ProductJpa> productsById = jpas.stream()
                .collect(Collectors.toMap(ProductJpa::getId, Function.identity()));

        if (productsById.size() != productIds.size()) {
            Set<String> missingIds = new LinkedHashSet<>(productIds);
            missingIds.removeAll(productsById.keySet());
            if (!missingIds.isEmpty()) {
                throw new NotFoundException("Produit(s) introuvable(s) : " + String.join(", ", missingIds));
            }
        }

        return productsById;
    }
}
