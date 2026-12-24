package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.domain.entity.IntentLogJpa;
import ch.sghaier.mystocky.dto.causal.CausalGraph;
import ch.sghaier.mystocky.services.InboxService;
import ch.sghaier.mystocky.services.IntentGraphService;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/intents")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'AGENT')")
public class IntentLogController {

    private final IntentLogService intentLogService;
    private final IntentGraphService intentGraphService;
    private final InboxService inboxService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> record(@RequestBody Map<String, Object> body) {
        String kind = str(body.get("kind"));
        String correlationId = str(body.get("correlationId"));
        String source = str(body.get("source"));
        String userId = str(body.get("userId"));
        if (userId == null) {
            Object payloadObj = body.get("payload");
            if (payloadObj instanceof Map) {
                userId = str(((Map<?, ?>) payloadObj).get("userId"));
            }
        }
        String locationScope = str(body.get("locationScope"), "");
        String payload = toJson(body.get("payload"));
        String result = str(body.get("result"), "");
        boolean success = bool(body.get("success"));
        long durationMs = lng(body.get("durationMs"));

        IntentLogJpa saved = intentLogService.recordIntent(
                kind, correlationId, source, userId, locationScope,
                payload, result, success, durationMs
        );
        return ResponseEntity.ok(Map.of(
                "id", saved.getId(),
                "correlationId", saved.getCorrelationId(),
                "kind", saved.getKind()
        ));
    }

    private static String str(Object v) { return v instanceof String s ? s : null; }
    private static String str(Object v, String d) { String s = str(v); return s != null ? s : d; }
    private static boolean bool(Object v) { return v instanceof Boolean b ? b : false; }
    private static long lng(Object v) { return v instanceof Number n ? n.longValue() : 0L; }
    private String toJson(Object v) {
        if (v == null) return "";
        if (v instanceof String s) return s;
        try { return objectMapper.writeValueAsString(v); } catch (JsonProcessingException e) { return v.toString(); }
    }

    @GetMapping("/recent")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Map<String, Object>> recent(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Page<IntentLogJpa> result = intentLogService.recent(page, size);
        return ResponseEntity.ok(Map.of(
                "content", result.getContent(),
                "page", result.getNumber(),
                "totalElements", result.getTotalElements(),
                "totalPages", result.getTotalPages()
        ));
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<?> getById(@PathVariable String id) {
        return intentLogService.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/by-kind/{kind}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Map<String, Object>> byKind(
            @PathVariable String kind,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Page<IntentLogJpa> result = intentLogService.findByKind(kind, page, size);
        return ResponseEntity.ok(Map.of(
                "content", result.getContent(),
                "page", result.getNumber(),
                "totalElements", result.getTotalElements(),
                "totalPages", result.getTotalPages()
        ));
    }

    @GetMapping("/{id}/graph")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<CausalGraph> graph(@PathVariable String id,
            @RequestParam(defaultValue = "5") int depth) {
        try {
            CausalGraph graph = intentGraphService.buildGraph(id, depth);
            return ResponseEntity.ok(graph);
        } catch (ch.sghaier.mystocky.exception.NotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/graph/by-movement/{movementId}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<CausalGraph> graphByMovement(@PathVariable String movementId,
            @RequestParam(defaultValue = "5") int depth) {
        try {
            CausalGraph graph = intentGraphService.buildGraphForMovement(movementId, depth);
            return ResponseEntity.ok(graph);
        } catch (ch.sghaier.mystocky.exception.NotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/correlation/{correlationId}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<?> byCorrelation(@PathVariable String correlationId) {
        return intentLogService.findByCorrelationId(correlationId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/inbox")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Map<String, Object>> inbox(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(inboxService.getInbox(page, size));
    }

    @GetMapping("/counts")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Map<String, Object>> counts() {
        return ResponseEntity.ok(Map.of(
                "byKind", Map.of(
                        "PURCHASE_RECEIPT", intentLogService.countByKind("PURCHASE_RECEIPT"),
                        "SALES_FULFILLMENT", intentLogService.countByKind("SALES_FULFILLMENT"),
                        "TRANSFER_EXECUTION", intentLogService.countByKind("TRANSFER_EXECUTION"),
                        "RETURN_EXECUTION", intentLogService.countByKind("RETURN_EXECUTION"),
                        "MANUAL_ADJUSTMENT", intentLogService.countByKind("MANUAL_ADJUSTMENT")
                ),
                "successful", intentLogService.countBySuccess(true),
                "failed", intentLogService.countBySuccess(false)
        ));
    }
}

record RecordIntentRequest(
        String kind,
        String correlationId,
        String source,
        String userId,
        String locationScope,
        String payload,
        String result,
        boolean success,
        long durationMs
) {}
