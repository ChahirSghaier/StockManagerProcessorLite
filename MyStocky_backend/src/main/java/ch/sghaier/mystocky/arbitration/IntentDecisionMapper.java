package ch.sghaier.mystocky.arbitration;

import java.time.LocalDateTime;
import java.util.List;

public class IntentDecisionMapper {

    public static PriorityClass mapKindToPriorityClass(String kind) {
        if (kind == null) return PriorityClass.P3_OBSERVATION;
        return switch (kind) {
            case "SALES_FULFILLMENT", "RETURN_EXECUTION", "SALES_CANCELLATION" ->
                    PriorityClass.P0_HARD_COMMIT;
            case "TRANSFER_EXECUTION", "PURCHASE_RECEIPT" ->
                    PriorityClass.P1_STRUCTURAL;
            case "MANUAL_ADJUSTMENT", "RECONCILIATION_EXECUTED" ->
                    PriorityClass.P3_OBSERVATION;
            case "SYSTEM_INIT", "COMPANY_INIT", "LICENSE_INIT", "MODULE_INIT" ->
                    PriorityClass.P0_HARD_COMMIT;
            default -> PriorityClass.P3_OBSERVATION;
        };
    }

    public static String deriveResourceKey(String kind, String entityId) {
        if (entityId == null || entityId.isBlank()) return "system:" + kind;
        return switch (kind) {
            case "SALES_FULFILLMENT", "RETURN_EXECUTION", "TRANSFER_EXECUTION",
                 "MANUAL_ADJUSTMENT", "RECONCILIATION_EXECUTED", "PURCHASE_RECEIPT" ->
                    "stock:" + entityId;
            case "SALES_CANCELLATION" -> "stock:" + entityId;
            default -> "system:" + kind;
        };
    }

    public static String deriveEntityId(String kind, String payload) {
        if (payload == null || payload.isBlank()) return "";
        if (payload.contains("\"productId\"")) {
            return extractField(payload, "productId");
        }
        if (payload.contains("\"product\"")) {
            return extractField(payload, "product");
        }
        return "";
    }

    public static IntentDecision fromIntentData(String intentId, String kind, String correlationId,
                                                  String payload, LocalDateTime timestamp) {
        String entityId = deriveEntityId(kind, payload);
        PriorityClass priority = mapKindToPriorityClass(kind);
        String resourceKey = deriveResourceKey(kind, entityId);
        return IntentDecision.from(intentId, kind, entityId, timestamp, correlationId,
                priority, resourceKey, payload, List.of());
    }

    private static String extractField(String json, String field) {
        int idx = json.indexOf("\"" + field + "\"");
        if (idx < 0) return "";
        int colonIdx = json.indexOf(":", idx + field.length() + 2);
        if (colonIdx < 0) return "";
        String afterColon = json.substring(colonIdx + 1).trim();
        if (afterColon.startsWith("\"")) {
            int endQuote = afterColon.indexOf("\"", 1);
            return endQuote > 1 ? afterColon.substring(1, endQuote) : "";
        }
        int end = afterColon.indexOf(",");
        int endBrace = afterColon.indexOf("}");
        int endBracket = afterColon.indexOf("]");
        int actualEnd = Math.min(
                end > 0 ? end : Integer.MAX_VALUE,
                Math.min(endBrace > 0 ? endBrace : Integer.MAX_VALUE,
                        endBracket > 0 ? endBracket : Integer.MAX_VALUE));
        return actualEnd < Integer.MAX_VALUE ? afterColon.substring(0, actualEnd).trim() : afterColon.trim();
    }
}
