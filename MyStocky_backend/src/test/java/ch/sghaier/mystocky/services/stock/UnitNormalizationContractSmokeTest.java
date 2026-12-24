package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.domain.stock.dto.StockAdjustmentRequest;
import ch.sghaier.mystocky.domain.stock.dto.StockAdjustmentResponse;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockExitRequest;
import ch.sghaier.mystocky.dto.stock.StockTransferRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@Transactional
class UnitNormalizationContractSmokeTest {

    @Autowired
    private StockWorkflowFacade stockWorkflowFacade;
    @Autowired
    private JpaProductRepository productRepository;
    @Autowired
    private JpaStockLocationRepository locationRepository;
    @Autowired
    private JpaStockBalanceRepository balanceRepository;
    @Autowired
    private JpaStockMovementRepository movementRepository;

    private final List<String> createdProducts = new ArrayList<>();
    private final List<String> createdLocations = new ArrayList<>();

    @AfterEach
    void cleanup() {
        createdProducts.forEach(id -> {
            balanceRepository.deleteByProduct_Id(id);
            productRepository.deleteById(id);
        });
        createdProducts.clear();
        createdLocations.forEach(code -> locationRepository.findByCode(code)
                .ifPresent(loc -> locationRepository.deleteById(loc.getId())));
        createdLocations.clear();
    }

    private String seedProduct(String baseUnit) {
        ProductJpa p = new ProductJpa();
        p.setId(UUID.randomUUID().toString());
        p.setSku("SKU-SMOKE-" + baseUnit + "-" + UUID.randomUUID().toString().substring(0, 6));
        p.setNom("Produit smoke " + baseUnit);
        p.setBaseUnit(baseUnit);
        p.setActif(true);
        p.setUnitSystem(baseUnit);
        p.setDateCreation(LocalDateTime.now());
        p.setDateModification(LocalDateTime.now());
        productRepository.save(p);
        createdProducts.add(p.getId());
        return p.getId();
    }

    private void seedLocation(String code) {
        if (locationRepository.findByCode(code).isPresent()) {
            return;
        }
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(UUID.randomUUID().toString());
        loc.setCode(code);
        loc.setLabel("Emplacement " + code);
        loc.setType(LocationType.STORE);
        loc.setKind(LocationKind.STORAGE_AREA);
        loc.setActive(true);
        loc.setDisplayOrder(0);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        locationRepository.save(loc);
        createdLocations.add(code);
    }

    private StockBalanceJpa expectSingleBalance(String productId, String location, String unit) {
        List<StockBalanceJpa> rows = balanceRepository
                .findAllByProductIdAndLocationCode(productId, location);
        List<StockBalanceJpa> matching = rows.stream()
                .filter(b -> b.getBaseUnit().equalsIgnoreCase(unit))
                .toList();
        assertEquals(1, matching.size(),
                "Expected exactly 1 balance for unit '" + unit + "' at " + location
                        + ", got " + rows.stream().map(StockBalanceJpa::getBaseUnit).toList());
        return matching.get(0);
    }

    @Test
    @WithMockUser(username = "smoke-user-1", roles = "ADMIN")
    void entryExitTransferAdjustment_withAliasedUnits_shouldWriteSingleCanonicalBalance() {
        seedLocation("LOC-SMOKE-1");
        seedLocation("LOC-SMOKE-2");
        String productId = seedProduct("piece");

        // ENTRY, variantes de saisie (PIECE / piece / PIECES) → une seule balance "piece"
        stockWorkflowFacade.entry(new StockEntryRequest(productId, "LOC-SMOKE-1", 10.0, "PIECE", "reception", "SMOKE-ENTRY-1", null));
        stockWorkflowFacade.entry(new StockEntryRequest(productId, "LOC-SMOKE-1", 5.0, "piece", "reception", "SMOKE-ENTRY-2", null));

        StockBalanceJpa loc1 = expectSingleBalance(productId, "LOC-SMOKE-1", "piece");
        assertEquals(15.0, loc1.getCurrentQuantity(), 0.001);

        // PIPELINE : "PCS" (alias de piece) doit retomber sur la même balance canonique
        stockWorkflowFacade.entry(new StockEntryRequest(productId, "LOC-SMOKE-1", 30.0, "pcs", "reception", "SMOKE-ENTRY-3", null));
        StockBalanceJpa loc1Again = expectSingleBalance(productId, "LOC-SMOKE-1", "piece");
        assertEquals(45.0, loc1Again.getCurrentQuantity(), 0.001);

        // TRANSFER avec alias "piece" (variante majuscule) → 2 balances mais 1 par localisation/unité
        var transferResponse = stockWorkflowFacade.transfer(new StockTransferRequest(
                productId, "LOC-SMOKE-1", "LOC-SMOKE-2", 4.0, "PIECE", "transfer", null));
        assertNotNull(transferResponse);

        StockBalanceJpa transSrc = expectSingleBalance(productId, "LOC-SMOKE-1", "piece");
        StockBalanceJpa transDst = expectSingleBalance(productId, "LOC-SMOKE-2", "piece");
        assertEquals(41.0, transSrc.getCurrentQuantity(), 0.001);
        assertEquals(4.0, transDst.getCurrentQuantity(), 0.001);

        // EXIT avec "PCS" (alias) → balance canonique, pas de doublon
        stockWorkflowFacade.exit(new StockExitRequest(productId, "LOC-SMOKE-2", 2.0, "PCS", "sale", "SMOKE-EXIT-1", null));
        StockBalanceJpa afterExit = expectSingleBalance(productId, "LOC-SMOKE-2", "piece");
        assertEquals(2.0, afterExit.getCurrentQuantity(), 0.001);

        // ADJUSTMENT avec "PC" → même balance canonique
        StockAdjustmentResponse adjustment = stockWorkflowFacade.adjustment(new StockAdjustmentRequest(
                productId, "LOC-SMOKE-2", 1.0, "pc", "adjustment", "SMOKE-ADJ-1"));
        assertNotNull(adjustment);
        StockBalanceJpa afterAdjust = expectSingleBalance(productId, "LOC-SMOKE-2", "piece");
        assertEquals(3.0, afterAdjust.getCurrentQuantity(), 0.001);

        // Tous les mouvements sont archivés avec unitécanonique
        List<StockMovementJpa> movements = movementRepository.findByProduct_Id(productId);
        assertNotNull(movements);
        assertTrue(movements.size() >= 4, "Expected at least 4 movements, got " + movements.size());
        assertTrue(movements.stream().allMatch(m -> m.getUnitCode().equals("piece")),
                "All movements must be stored with unitCode 'piece'");
    }

    @Test
    @WithMockUser(username = "smoke-2", roles = "ADMIN")
    void packetAliases_shouldMapToCanonicalPacket() {
        seedLocation("LOC-SMOKE-3");
        String productId = seedProduct("packet");

        stockWorkflowFacade.entry(new StockEntryRequest(productId, "LOC-SMOKE-3", 12.0, "PACKET", "reception", "SMOKE-PAC-1", null));
        stockWorkflowFacade.entry(new StockEntryRequest(productId, "LOC-SMOKE-3", 3.0, "paquet", "reception", "SMOKE-PAC-2", null));

        StockBalanceJpa balance = expectSingleBalance(productId, "LOC-SMOKE-3", "packet");
        assertEquals(15.0, balance.getCurrentQuantity(), 0.001);

        List<StockMovementJpa> movements = movementRepository.findByProduct_Id(productId);
        assertTrue(movements.size() >= 2);
        assertTrue(movements.stream().allMatch(m -> m.getUnitCode().equals("packet")), "unitCode must be packet");
    }
}
