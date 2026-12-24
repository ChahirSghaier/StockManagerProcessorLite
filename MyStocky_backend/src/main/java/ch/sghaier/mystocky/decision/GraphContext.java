package ch.sghaier.mystocky.decision;

import ch.sghaier.mystocky.explain.CrossDomainExplainResponse;
import ch.sghaier.mystocky.explain.UnifiedExplainNode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.Getter;

@Getter
public class GraphContext {

    private final String entityType;
    private final String entityId;
    private final double correlationScore;
    private final List<UnifiedExplainNode> nodes;
    private final Map<String, List<UnifiedExplainNode>> groupedByTheme;

    private final String customerSegment;
    private final String customerLoyaltyLevel;
    private final boolean customerActive;
    private final int totalInvoices;
    private final double totalRevenue;
    private final double averageBasket;
    private final double purchaseFrequencyPerMonth;
    private final LocalDate lastPurchaseDate;
    private final LocalDate firstPurchaseDate;
    private final List<String> topProductNames;
    private final int topProductCount;
    private final double discountUsageRatio;
    private final boolean hasStockPressureSignal;

    public GraphContext(CrossDomainExplainResponse response) {
        this.entityType = response.getEntityType();
        this.entityId = response.getEntityId();
        this.correlationScore = response.getCorrelationScore();
        this.nodes = response.getNodes() != null ? response.getNodes() : List.of();
        this.groupedByTheme = response.getGroupedByTheme() != null
                ? response.getGroupedByTheme() : Map.of();

        this.customerSegment = extractField("CUSTOMER_BASE", "Segment");
        this.customerLoyaltyLevel = extractField("CUSTOMER_BASE", "Fid\u00e9lit\u00e9");
        this.customerActive = "Oui".equalsIgnoreCase(extractField("CUSTOMER_BASE", "Actif"));
        this.totalInvoices = extractInt("CUSTOMER_ACTIVITY",
                Pattern.compile("(\\d+)\\s*facture"), 0);
        this.totalRevenue = extractDouble("CUSTOMER_ACTIVITY",
                Pattern.compile("CA total:\\s*([\\d\\s,.]+)\\s*TND"), 0.0);
        this.averageBasket = extractDouble("CUSTOMER_ACTIVITY",
                Pattern.compile("panier moyen:\\s*([\\d\\s,.]+)\\s*TND"), 0.0);
        this.purchaseFrequencyPerMonth = extractDouble("CUSTOMER_BEHAVIOR",
                Pattern.compile("Fr\u00e9quence:\\s*([\\d.]+)\\s*achats/mois"), 0.0);
        this.lastPurchaseDate = extractDate("CUSTOMER_RECENCY",
                Pattern.compile("Dernier achat:\\s*(\\S+)"));
        this.firstPurchaseDate = LocalDate.now().minusYears(1);
        this.topProductNames = extractTopProductNames();
        this.topProductCount = extractInt("CUSTOMER_BEHAVIOR",
                Pattern.compile("(\\d+)\\s*produit\\(s\\) distinct"), 0);
        this.discountUsageRatio = extractDiscountRatio();
        this.hasStockPressureSignal = hasNodeType("STOCK")
                || groupedByTheme.containsKey("OPERATIONS");
    }

    public boolean hasNodeType(String type) {
        return nodes.stream().anyMatch(n -> type.equals(n.getType()));
    }

    public Optional<UnifiedExplainNode> findNode(String type) {
        return nodes.stream().filter(n -> type.equals(n.getType())).findFirst();
    }

    public double getRevenueTier() {
        if (totalRevenue >= 50000) return 3.0;
        if (totalRevenue >= 10000) return 2.0;
        return 1.0;
    }

    private String extractField(String nodeType, String fieldLabel) {
        Optional<UnifiedExplainNode> node = findNode(nodeType);
        if (node.isEmpty()) return null;
        String msg = node.get().getMessage();
        if (msg == null || msg.isBlank()) return null;
        Pattern p = Pattern.compile(fieldLabel + ":\\s*([^,]+)");
        Matcher m = p.matcher(msg);
        if (m.find()) {
            String val = m.group(1).trim();
            if ("N/A".equals(val) || "null".equalsIgnoreCase(val)) return null;
            return val;
        }
        return null;
    }

    private int extractInt(String nodeType, Pattern pattern, int defaultValue) {
        Optional<UnifiedExplainNode> node = findNode(nodeType);
        if (node.isEmpty()) return defaultValue;
        String msg = node.get().getMessage();
        if (msg == null) return defaultValue;
        Matcher m = pattern.matcher(msg);
        if (m.find()) {
            try {
                return Integer.parseInt(m.group(1).replaceAll("\\s", ""));
            } catch (NumberFormatException e) {
                return defaultValue;
            }
        }
        return defaultValue;
    }

    private double extractDouble(String nodeType, Pattern pattern, double defaultValue) {
        Optional<UnifiedExplainNode> node = findNode(nodeType);
        if (node.isEmpty()) return defaultValue;
        String msg = node.get().getMessage();
        if (msg == null) return defaultValue;
        Matcher m = pattern.matcher(msg);
        if (m.find()) {
            try {
                return Double.parseDouble(m.group(1).replaceAll("[\\s,]", ""));
            } catch (NumberFormatException e) {
                return defaultValue;
            }
        }
        return defaultValue;
    }

    private LocalDate extractDate(String nodeType, Pattern pattern) {
        Optional<UnifiedExplainNode> node = findNode(nodeType);
        if (node.isEmpty()) return null;
        String msg = node.get().getMessage();
        if (msg == null) return null;
        Matcher m = pattern.matcher(msg);
        if (m.find()) {
            try {
                return LocalDate.parse(m.group(1), DateTimeFormatter.ISO_LOCAL_DATE);
            } catch (DateTimeParseException e) {
                return null;
            }
        }
        return null;
    }

    private List<String> extractTopProductNames() {
        Optional<UnifiedExplainNode> node = findNode("CUSTOMER_TOP_PRODUCTS");
        if (node.isEmpty()) return List.of();
        String msg = node.get().getMessage();
        if (msg == null) return List.of();
        List<String> names = new ArrayList<>();
        Pattern p = Pattern.compile("([^(\\d]+?)\\s*\\(\\d+x\\)");
        Matcher m = p.matcher(msg);
        while (m.find()) {
            names.add(m.group(1).trim());
        }
        return names;
    }

    private double extractDiscountRatio() {
        Optional<UnifiedExplainNode> node = findNode("PRICING");
        if (node.isEmpty()) return 0.0;
        Object discountObj = node.get().getSignals().get("discountRatio");
        if (discountObj instanceof Number n) return n.doubleValue();
        return 0.0;
    }
}
