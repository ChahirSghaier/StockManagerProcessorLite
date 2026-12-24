package ch.sghaier.mystocky.dto.produit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.core.JsonProcessingException;

/** Explicit transport intent for one Money v2 reference price. */
public record MoneyV2PriceMutationRequest(Operation operation, MoneyV2PriceDto value) {
    public enum Operation { KEEP, SET, CLEAR }

    public static MoneyV2PriceMutationRequest parse(JsonNode node, ObjectMapper objectMapper) {
        if (node == null || !node.isObject()) {
            throw new IllegalArgumentException("Each pricing mutation must be an object");
        }
        node.fieldNames().forEachRemaining(name -> {
            if (!name.equals("operation") && !name.equals("value")) {
                throw new IllegalArgumentException("Unknown pricing mutation field: " + name);
            }
        });
        JsonNode operationNode = node.get("operation");
        if (operationNode == null || !operationNode.isTextual()) {
            throw new IllegalArgumentException("Pricing mutation operation is required");
        }
        final Operation operation;
        try {
            operation = Operation.valueOf(operationNode.textValue());
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Unsupported pricing mutation operation", exception);
        }

        JsonNode valueNode = node.get("value");
        if (operation == Operation.SET) {
            if (valueNode == null || valueNode.isNull() || !valueNode.isObject()) {
                throw new IllegalArgumentException("SET pricing mutation requires a value object");
            }
            try {
                return new MoneyV2PriceMutationRequest(operation,
                        objectMapper.treeToValue(valueNode, MoneyV2PriceDto.class));
            } catch (JsonProcessingException exception) {
                throw new IllegalArgumentException("Invalid Money v2 price value", exception);
            }
        }
        if (valueNode != null) {
            throw new IllegalArgumentException(operation + " pricing mutation must not contain a value");
        }
        return new MoneyV2PriceMutationRequest(operation, null);
    }
}
