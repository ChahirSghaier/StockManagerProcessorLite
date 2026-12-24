package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaProductUnitRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import ch.sghaier.mystocky.entities.stock.UnitCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Slf4j
public class StockWriteService {

    private final JpaStockMovementRepository stockMovementRepository;
    private final StockBalanceService stockBalanceService;
    private final JpaProductUnitRepository productUnitRepository;
    private final JpaProductRepository productRepository;
    private final JpaStockLocationRepository stockLocationRepository;

    @Transactional
    public boolean logMovementOnly(StockMovementCommand movement) {
        productRepository.lockProductRowForUpdate(movement.getProduitId());
        StockMovementJpa jpa = toJpa(movement);
        stockMovementRepository.save(jpa);
        return true;
    }

    @Transactional
    public boolean writeStockChange(StockMovementCommand movement) {
        return writeStockChangeResult(movement).written();
    }

    @Transactional
    public String writeStockChangeAndGetMovementId(StockMovementCommand movement) {
        return writeStockChangeResult(movement).movementId();
    }

    private StockWriteResult writeStockChangeResult(StockMovementCommand movement) {
        productRepository.lockProductRowForUpdate(movement.getProduitId());
        String key = movement.getIdempotencyKey();
        if (key != null && !key.isBlank()) {
            var existing = stockMovementRepository.findByIdempotencyKey(key);
            if (existing.isPresent()) {
                log.debug("Idempotent write skipped for key={}", key);
                return new StockWriteResult(false, existing.get().getId());
            }
        }

        StockMovementJpa jpa = toJpa(movement);
        stockMovementRepository.save(jpa);

        updateBalance(movement);

        return new StockWriteResult(true, jpa.getId());
    }

    private record StockWriteResult(boolean written, String movementId) {}

    private StockMovementJpa toJpa(StockMovementCommand m) {
        StockMovementJpa jpa = new StockMovementJpa();
        jpa.setId(m.getId() != null ? m.getId() : java.util.UUID.randomUUID().toString());
        jpa.setProduct(productRepository.getReferenceById(m.getProduitId()));
        jpa.setSku(m.getSku());
        jpa.setUnite(UnitNormalizer.normalize(m.getUnite()));
        jpa.setUnitCode(resolveUnitCode(m));
        jpa.setFromLocation(resolveLocation(m.getLocalisationSource()));
        jpa.setToLocation(resolveLocation(m.getLocalisationDestination()));
        jpa.setQuantite(m.getQuantite() != null ? m.getQuantite().doubleValue() : null);
        jpa.setUniteSaisie(m.getUniteSaisie());
        jpa.setQuantiteSaisie(m.getQuantiteSaisie() != null ? m.getQuantiteSaisie().doubleValue() : null);
        jpa.setQuantiteConvertie(m.getQuantiteConvertie() != null ? m.getQuantiteConvertie().doubleValue() : null);
        jpa.setType(m.getType() != null ? m.getType().name() : null);
        jpa.setOrigin(m.getOrigin());
        jpa.setOriginType(m.getOriginType() != null ? m.getOriginType().name() : null);
        jpa.setOriginId(m.getOriginId());
        jpa.setReferenceId(m.getReferenceId());
        jpa.setReferenceNumber(m.getReferenceNumber());
        jpa.setInvoiceType(m.getFactureType());
        jpa.setInvoiceNature(m.getFactureNature());
        jpa.setTvaApplicable(m.getTvaApplicable());
        jpa.setTauxTva(m.getTauxTva() != null ? m.getTauxTva().doubleValue() : null);
        jpa.setTransferId(m.getTransferId());
        jpa.setNotes(m.getNotes());
        jpa.setIdempotencyKey(m.getIdempotencyKey());
        jpa.setTimestamp(m.getTimestamp() != null ? m.getTimestamp() : LocalDateTime.now());
        jpa.setUserId(m.getUserId());
        return jpa;
    }

    private StockLocationJpa resolveLocation(String code) {
        if (code == null || code.isBlank()) return null;
        return stockLocationRepository.findByCode(code).orElse(null);
    }

    private void updateBalance(StockMovementCommand movement) {
        if (movement.getQuantite() == null) return;

        String normalizedUnit = UnitNormalizer.normalize(movement.getUnite());
        String location = null;
        BigDecimal delta = null;
        switch (movement.getType()) {
            case IN, INITIALIZATION -> {
                location = movement.getLocalisationDestination();
                delta = movement.getQuantite();
            }
            case OUT -> {
                location = movement.getLocalisationSource();
                delta = movement.getQuantite().negate();
            }
            case TRANSFER -> {
                stockBalanceService.applyDelta(
                        movement.getProduitId(),
                        movement.getLocalisationSource(),
                        normalizedUnit,
                        movement.getQuantite().negate()
                );
                location = movement.getLocalisationDestination();
                delta = movement.getQuantite();
            }
            case TRANSFER_OUT, ADJUSTMENT_OUT -> {
                location = movement.getLocalisationSource();
                delta = movement.getQuantite().negate();
            }
            case TRANSFER_IN, ADJUSTMENT_IN -> {
                location = movement.getLocalisationDestination();
                delta = movement.getQuantite();
            }
        }
        if (location == null || delta == null) return;
        stockBalanceService.applyDelta(
                movement.getProduitId(),
                location,
                normalizedUnit,
                delta
        );
    }

    private static String resolveUnitCode(StockMovementCommand m) {
        String unitCode = m.getUnitCode();
        if (unitCode != null) return unitCode;
        try {
            UnitCode code = UnitNormalizer.normalizeToCode(m.getUnite());
            return code.name();
        } catch (Exception e) {
            log.warn("Impossible de r\u00e9soudre l'unit\u00e9 '{}' en unitCode: {}", m.getUnite(), e.getMessage());
            return null;
        }
    }
}
