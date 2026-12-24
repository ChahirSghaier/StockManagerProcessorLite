package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.inventory.domain.model.StockItem;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.inventory.domain.model.StockMovement;
import ch.sghaier.mystocky.inventory.domain.model.Warehouse;
import ch.sghaier.mystocky.inventory.domain.vo.StockDelta;
import ch.sghaier.mystocky.services.produit.IStockService;
import ch.sghaier.mystocky.services.produit.StockQueryService;
import ch.sghaier.mystocky.services.rule.DefaultReservationService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
public class StockLegacyGatewayImpl implements StockLegacyGateway {

    private final IStockService stockService;
    private final StockQueryService stockQueryService;
    private final JpaStockBalanceRepository balanceRepository;
    private final JpaStockLocationRepository locationRepository;
    private final DefaultReservationService reservationService;
    private final StockToInventoryMapper toInventoryMapper;
    private final InventoryToStockMapper toStockMapper;

    @Override
    public void applyStockDeltaBatch(List<StockDelta> deltas, String userId) {
        List<IStockService.StockDeltaLine> lines = deltas.stream()
            .map(toStockMapper::toLegacyDeltaLine)
            .collect(Collectors.toList());
        stockService.applyStockDeltaBatch(lines, userId);
    }

    @Override
    public List<String> applyStockDeltaBatchAndReturnMovementIds(List<StockDelta> deltas, String userId) {
        List<IStockService.StockDeltaLine> lines = deltas.stream()
            .map(toStockMapper::toLegacyDeltaLine)
            .collect(Collectors.toList());
        return stockService.applyStockDeltaBatchAndReturnMovementIds(lines, userId);
    }

    @Override
    public Optional<StockItem> findBalance(String productId, String locationCode, String unit) {
        return balanceRepository.findByProductIdAndLocationCode(productId, locationCode)
            .map(toInventoryMapper::toStockItem);
    }

    @Override
    public List<StockItem> findBalancesByProduct(String productId) {
        return balanceRepository.findByProduct_Id(productId).stream()
            .map(toInventoryMapper::toStockItem)
            .collect(Collectors.toList());
    }

    @Override
    public List<StockItem> findBalancesByLocation(String locationCode) {
        return balanceRepository.findByLocationCode(locationCode).stream()
            .map(toInventoryMapper::toStockItem)
            .collect(Collectors.toList());
    }

    @Override
    public List<StockMovement> findMovementsByProduct(String productId) {
        return stockQueryService.getMovementsByProduit(productId,
                PageRequest.of(0, 5000)).getContent().stream()
            .map(toInventoryMapper::toStockMovement)
            .collect(Collectors.toList());
    }

    @Override
    public List<StockMovement> findRecentMovements(int limit) {
        return stockQueryService.listRecentMovementsForLegacyEndpoint().stream()
            .limit(limit)
            .map(toInventoryMapper::toStockMovement)
            .collect(Collectors.toList());
    }

    @Override
    public Map<String, Integer> findReservedByProduct(String productId) {
        return reservationService.getReservedByUnit(productId);
    }

    @Override
    public List<Warehouse> findActiveWarehouses() {
        return locationRepository.findByActiveTrue().stream()
            .map(toInventoryMapper::toWarehouseFromLocation)
            .collect(Collectors.toList());
    }

    @Override
    public Optional<Warehouse> findWarehouseByCode(String code) {
        return locationRepository.findByCode(code)
            .map(toInventoryMapper::toWarehouseFromLocation);
    }
}


