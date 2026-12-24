package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockBalanceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.dto.stock.WarehouseLocationLine;
import ch.sghaier.mystocky.dto.stock.WarehouseSummaryResponse;
import ch.sghaier.mystocky.exception.NotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StockLocationDashboardService {

    private final JpaStockLocationRepository stockLocationRepository;
    private final JpaStockBalanceRepository stockBalanceRepository;


    public WarehouseSummaryResponse getWarehouseSummary(String locationCode) {
        StockLocationJpa location = stockLocationRepository.findByCode(locationCode)
                .orElseThrow(() -> new NotFoundException("Location not found: " + locationCode));

        List<StockLocationJpa> children = stockLocationRepository.findByParent_Code(location.getCode());

        List<WarehouseLocationLine> lines = children.stream()
                .map(loc -> {
                    List<StockBalanceJpa> balances = stockBalanceRepository.findByLocationCode(loc.getCode());
                    double qty = balances.stream()
                            .filter(b -> b.getCurrentQuantity() != null)
                            .mapToDouble(StockBalanceJpa::getCurrentQuantity)
                            .sum();
                    return WarehouseLocationLine.builder()
                            .locationId(loc.getCode())
                            .label(loc.getLabel())
                            .quantity(qty)
                            .build();
                })
                .toList();

        String rootLabel = location.getLabel() != null ? location.getLabel() : location.getCode();
        return WarehouseSummaryResponse.builder()
                .warehouse(location.getCode())
                .label(rootLabel)
                .locations(lines)
                .build();
    }
}
