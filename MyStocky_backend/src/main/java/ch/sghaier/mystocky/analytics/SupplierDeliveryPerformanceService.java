package ch.sghaier.mystocky.analytics;

import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SupplierDeliveryPerformanceService {

    private final JpaStockMovementRepository movementRepository;

    public DeliveryReport getDeliveryReport() {
        List<StockMovementJpa> movements = movementRepository.findByOriginType("PURCHASE_RECEIPT");
        Map<String, List<StockMovementJpa>> byPo = movements.stream()
            .collect(Collectors.groupingBy(
                m -> m.getOriginId() != null ? m.getOriginId() : "UNKNOWN",
                LinkedHashMap::new, Collectors.toList()));

        List<PurchaseOrderDelivery> deliveries = byPo.entrySet().stream()
            .map(entry -> computePoDelivery(entry.getKey(), entry.getValue()))
            .toList();

        return new DeliveryReport(deliveries, deliveries.size());
    }

    private PurchaseOrderDelivery computePoDelivery(String poId, List<StockMovementJpa> movements) {
        int receiptCount = movements.size();
        double totalReceived = movements.stream()
            .mapToDouble(m -> m.getQuantite() != null ? m.getQuantite() : 0.0)
            .sum();
        LocalDateTime firstReceipt = movements.stream()
            .map(StockMovementJpa::getTimestamp)
            .min(LocalDateTime::compareTo).orElse(null);
        LocalDateTime lastReceipt = movements.stream()
            .map(StockMovementJpa::getTimestamp)
            .max(LocalDateTime::compareTo).orElse(null);

        return new PurchaseOrderDelivery(poId, receiptCount, totalReceived, firstReceipt, lastReceipt);
    }

    public record PurchaseOrderDelivery(
        String purchaseOrderId,
        int receiptCount,
        double totalReceivedQuantity,
        LocalDateTime firstReceipt,
        LocalDateTime lastReceipt
    ) {
        public boolean hasMultipleReceipts() {
            return receiptCount > 1;
        }
    }

    public record DeliveryReport(
        List<PurchaseOrderDelivery> deliveries,
        int totalPurchaseOrders
    ) {
        public double averageReceiptsPerPo() {
            return totalPurchaseOrders > 0
                ? (double) deliveries.stream().mapToInt(PurchaseOrderDelivery::receiptCount).sum()
                    / totalPurchaseOrders
                : 0.0;
        }
    }
}
