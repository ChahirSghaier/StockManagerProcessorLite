package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DefaultReservationService implements ReservationService {

    private final JpaInvoiceLineRepository invoiceLineRepository;

    @Override
    public Map<String, Integer> getReservedByUnit(String productId) {
        if (productId == null) return Map.of();

        List<Object[]> rows = invoiceLineRepository.aggregateReservedByProductId(productId);
        if (rows == null || rows.isEmpty()) return Map.of();

        Map<String, Integer> reserved = new HashMap<>();
        for (Object[] row : rows) {
            String unit = (String) row[0];
            Number qty = (Number) row[1];
            if (unit != null && qty != null) {
                reserved.put(unit, qty.intValue());
            }
        }
        return reserved;
    }
}
