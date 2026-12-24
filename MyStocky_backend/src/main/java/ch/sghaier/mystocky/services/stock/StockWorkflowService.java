package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.stock.*;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

@Deprecated(since = "RC2.0", forRemoval = true)
@Service
@RequiredArgsConstructor
public class StockWorkflowService {

    private final CurrentUserProvider currentUserProvider;
    private final IntentLogService intentLogService;
    private final ObjectMapper objectMapper;
    private final JpaStockMovementRepository stockMovementRepository;

    @Transactional
    public StockEntryResponse entry(StockEntryRequest request) {
        long startTime = System.currentTimeMillis();
        String requestId = UUID.randomUUID().toString();
        String movementId = UUID.randomUUID().toString();
        String correlationId = UUID.randomUUID().toString();
        String userId = currentUserProvider.getCurrentUserId();

        try {
            // TODO: Implement entry logic using existing repositories

            logIntent("STOCK_ENTRY",
                    correlationId,
                    userId, request.locationCode(),
                    toJson(request), "{\"status\":\"pending_implementation\"}", true,
                    System.currentTimeMillis() - startTime);

            return new StockEntryResponse(
                    true,
                    requestId,
                    movementId,
                    request.productId(),
                    request.locationCode(),
                    request.quantity(),
                    request.unit(),
                    0.0,
                    request.quantity(),
                    request.reason(),
                    request.sourceReference(),
                    new BalanceInfo(0.0, request.quantity(), 1L),
                    Instant.now().toString(),
                    userId,
                    "INTENT-" + System.currentTimeMillis()
            );
        } catch (Exception e) {
            logIntent("STOCK_ENTRY",
                    correlationId,
                    userId, request.locationCode(),
                    toJson(request), "{\"error\":\"" + e.getMessage() + "\"}", false,
                    System.currentTimeMillis() - startTime);
            throw new RuntimeException(e);
        }
    }

    @Transactional
    public StockExitResponse exit(StockExitRequest request) {
        long startTime = System.currentTimeMillis();
        String requestId = UUID.randomUUID().toString();
        String movementId = UUID.randomUUID().toString();
        String correlationId = UUID.randomUUID().toString();
        String userId = currentUserProvider.getCurrentUserId();

        try {
            // TODO: Implement exit logic using existing repositories

            logIntent("STOCK_EXIT",
                    correlationId,
                    userId, request.locationCode(),
                    toJson(request), "{\"status\":\"pending_implementation\"}", true,
                    System.currentTimeMillis() - startTime);

            return new StockExitResponse(
                    true,
                    requestId,
                    movementId,
                    request.productId(),
                    request.locationCode(),
                    request.quantity(),
                    request.unit(),
                    request.quantity(),
                    0.0,
                    request.reason(),
                    request.destinationReference(),
                    new BalanceInfo(request.quantity(), 0.0, 1L),
                    Instant.now().toString(),
                    userId,
                    "INTENT-" + System.currentTimeMillis()
            );
        } catch (Exception e) {
            logIntent("STOCK_EXIT",
                    correlationId,
                    userId, request.locationCode(),
                    toJson(request), "{\"error\":\"" + e.getMessage() + "\"}", false,
                    System.currentTimeMillis() - startTime);
            throw new RuntimeException(e);
        }
    }

    @Transactional
    public StockTransferResponse transfer(StockTransferRequest request) {
        long startTime = System.currentTimeMillis();
        String requestId = UUID.randomUUID().toString();
        String correlationId = UUID.randomUUID().toString();
        String outMovementId = UUID.randomUUID().toString();
        String inMovementId = UUID.randomUUID().toString();
        String userId = currentUserProvider.getCurrentUserId();

        try {
            // TODO: Implement transfer logic using existing repositories

            logIntent("STOCK_TRANSFER",
                    correlationId,
                    userId, request.sourceLocation(),
                    toJson(request), "{\"status\":\"pending_implementation\"}", true,
                    System.currentTimeMillis() - startTime);

            return new StockTransferResponse(
                    true,
                    requestId,
                    correlationId,
                    outMovementId,
                    inMovementId,
                    request.productId(),
                    request.sourceLocation(),
                    request.destinationLocation(),
                    request.quantity(),
                    request.unit(),
                    request.quantity(),
                    0.0,
                    0.0,
                    request.quantity(),
                    Instant.now().toString(),
                    userId,
                    "INTENT-" + System.currentTimeMillis()
            );
        } catch (Exception e) {
            logIntent("STOCK_TRANSFER",
                    correlationId,
                    userId, request.sourceLocation(),
                    toJson(request), "{\"error\":\"" + e.getMessage() + "\"}", false,
                    System.currentTimeMillis() - startTime);
            throw new RuntimeException(e);
        }
    }

    @Transactional(readOnly = true)
    public StockHistoryResponse history(
            String productId,
            String locationCode,
            LocalDate startDate,
            LocalDate endDate,
            String reason,
            int limit,
            int offset) {

        long startTime = System.currentTimeMillis();
        String userId = currentUserProvider.getCurrentUserId();
        String correlationId = UUID.randomUUID().toString();

        try {
            // Validate at least one filter
            if ((productId == null || productId.isEmpty()) &&
                    (locationCode == null || locationCode.isEmpty())) {
                throw new IllegalArgumentException("At least one filter required: productId or locationCode");
            }

            if (reason != null && reason.isBlank()) {
                reason = null;
            }

            // Validate limit
            if (limit < 1 || limit > 500) {
                throw new IllegalArgumentException("Limit must be between 1 and 500");
            }

            String reasonFilter = (reason != null && !reason.isEmpty()) ? reason : null;
            PageRequest pageable = PageRequest.of(
                    Math.max(0, offset),
                    limit,
                    Sort.by(Sort.Direction.DESC, "timestamp"));

            List<StockMovementJpa> movements;
            long total;
            if (locationCode != null && !locationCode.isEmpty()) {
                LocalDateTime from = startDate != null ? startDate.atStartOfDay() : null;
                LocalDateTime to = endDate != null ? endDate.atTime(LocalTime.MAX) : null;
                Page<StockMovementJpa> page = stockMovementRepository.findByLocationCodePaginated(locationCode, from, to, pageable);
                movements = page.getContent();
                total = page.getTotalElements();
            } else if (productId != null && !productId.isEmpty()) {
                var page = stockMovementRepository.findByProduct_Id(productId, pageable);
                movements = page.getContent();
                total = page.getTotalElements();
            } else {
                movements = List.of();
                total = 0;
            }

            if (reasonFilter != null) {
                List<StockMovementJpa> filtered = movements.stream()
                        .filter(m -> reasonFilter.equalsIgnoreCase(m.getReferenceNumber()))
                        .toList();
                total = filtered.size();
                movements = filtered;
            }

            List<MovementHistory> mapped = movements.stream()
                    .map(m -> toHistoryItem(m, locationCode))
                    .toList();

            logIntent("STOCK_HISTORY_QUERY",
                    correlationId,
                    userId, locationCode,
                    toJson(new java.util.LinkedHashMap<>()),
                    "{\"status\":\"ok\",\"total\":" + mapped.size() + "}", true,
                    System.currentTimeMillis() - startTime);

            return new StockHistoryResponse(
                    true,
                    (int) total,
                    limit,
                    offset,
                    mapped
            );
        } catch (Exception e) {
            var queryForLog = new java.util.HashMap<String, String>();
            queryForLog.put("productId", productId);
            queryForLog.put("locationCode", locationCode);

            logIntent("STOCK_HISTORY_QUERY",
                    correlationId,
                    userId, locationCode,
                    toJson(queryForLog),
                    "{\"error\":\"" + e.getMessage() + "\"}", false,
                    System.currentTimeMillis() - startTime);
            throw new RuntimeException(e);
        }
    }

    private MovementHistory toHistoryItem(StockMovementJpa m, String requestedLocation) {
        String locationCode = requestedLocation;
        if (locationCode == null || locationCode.isBlank()) {
            locationCode = m.getLocalisationDestination() != null
                    ? m.getLocalisationDestination()
                    : m.getLocalisationSource();
        }
        return new MovementHistory(
                m.getId(),
                m.getProductId(),
                locationCode,
                m.getType(),
                m.getQuantite() != null ? m.getQuantite() : 0.0,
                m.getUnitCode() != null ? m.getUnitCode() : m.getUnite(),
                0.0,
                0.0,
                m.getReferenceNumber(),
                m.getReferenceId(),
                m.getNotes(),
                m.getTimestamp() != null ? m.getTimestamp().toString() : null,
                m.getUserId()
        );
    }

    private void logIntent(String intentType, String correlationId, String userId,
                          String locationCode, String inputJson, String outputJson,
                          boolean success, long durationMs) {
        try {
            intentLogService.recordIntent(
                    intentType,
                    correlationId,
                    "REST_API",
                    userId,
                    locationCode,
                    inputJson,
                    outputJson,
                    success,
                    durationMs
            );
        } catch (Exception e) {
            // Silently ignore intent logging errors
        }
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return obj.toString();
        }
    }
}
