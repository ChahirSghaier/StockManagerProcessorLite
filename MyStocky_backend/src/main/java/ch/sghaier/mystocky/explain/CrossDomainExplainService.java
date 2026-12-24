package ch.sghaier.mystocky.explain;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class CrossDomainExplainService {

    private static final Map<String, Double> DOMAIN_WEIGHTS = Map.of(
            "CUSTOMER", 0.8,
            "PRICING", 1.0,
            "INVOICE", 1.0,
            "STOCK", 0.6
    );

    private static final Map<String, String> SIGNAL_THEMES = new HashMap<>();
    static {
        SIGNAL_THEMES.put("CUSTOMER_BASE", "IDENTITY");
        SIGNAL_THEMES.put("CUSTOMER_ACTIVITY", "BEHAVIOR");
        SIGNAL_THEMES.put("CUSTOMER_BEHAVIOR", "BEHAVIOR");
        SIGNAL_THEMES.put("CUSTOMER_RECENCY", "BEHAVIOR");
        SIGNAL_THEMES.put("CUSTOMER_TOP_PRODUCTS", "PREFERENCES");
        SIGNAL_THEMES.put("PRICING", "FINANCIAL");
        SIGNAL_THEMES.put("INVOICE", "FINANCIAL");
        SIGNAL_THEMES.put("STOCK", "OPERATIONS");
    }

    private static final Set<String> HIGH_VALUE_SIGNALS = Set.of(
            "CUSTOMER_ACTIVITY", "PRICING", "INVOICE");

    private final List<ExplainProvider> providers;

    public CrossDomainExplainResponse explain(String entityId, EntityType type) {
        return explain(entityId, type, DecisionContext.current());
    }

    public CrossDomainExplainResponse explain(String entityId, EntityType type, DecisionContext ctx) {
        DecisionContext safeCtx = ctx != null ? ctx : DecisionContext.current();
        List<ExplainContext> contexts = providers.stream()
                .filter(p -> p.supports(type))
                .map(p -> safeExplain(p, entityId, safeCtx))
                .filter(c -> c != null && c.getConfidence() != ConfidenceLevel.LOW)
                .toList();

        List<UnifiedExplainNode> nodes = normalize(contexts, entityId, type);
        Map<String, List<UnifiedExplainNode>> grouped = correlate(nodes);
        String narrative = buildNarrative(grouped, nodes, type);
        double score = computeCorrelationScore(nodes);

        List<String> correlatedSignals = new ArrayList<>();
        for (Map.Entry<String, List<UnifiedExplainNode>> entry : grouped.entrySet()) {
            String summary = entry.getValue().stream()
                    .map(n -> n.getDomain() + ":" + n.getType())
                    .distinct()
                    .collect(Collectors.joining(" + "));
            correlatedSignals.add(entry.getKey() + " → " + summary);
        }

        CrossDomainExplainResponse response = CrossDomainExplainResponse.builder()
                .entityType(type.name())
                .entityId(entityId)
                .summary(narrative)
                .correlationScore(score)
                .nodes(nodes)
                .correlatedSignals(correlatedSignals)
                .groupedByTheme(grouped)
                .build();

        response.setCorrelationScore(Math.round(score * 100.0) / 100.0);
        return response;
    }

    private ExplainContext safeExplain(ExplainProvider provider, String entityId, DecisionContext ctx) {
        try {
            return provider.explain(entityId, ctx);
        } catch (Exception e) {
            return null;
        }
    }

    List<UnifiedExplainNode> normalize(List<ExplainContext> contexts, String entityId, EntityType type) {
        List<UnifiedExplainNode> nodes = new ArrayList<>();
        for (ExplainContext ctx : contexts) {
            String domain = type.name();
            double domainWeight = DOMAIN_WEIGHTS.getOrDefault(domain, 0.5);

            for (ExplanationItem reason : ctx.getReasons()) {
                if (reason == null || reason.getDomain() == null) continue;

                double impactWeight = switch (reason.getImpact() != null ? reason.getImpact() : ImpactLevel.LOW) {
                    case HIGH -> 1.0;
                    case MEDIUM -> 0.6;
                    default -> 0.3;
                };

                UnifiedExplainNode node = UnifiedExplainNode.builder()
                        .domain(domain)
                        .entityId(entityId)
                        .type(reason.getDomain())
                        .weight(domainWeight * impactWeight)
                        .message(reason.getMessage() != null ? reason.getMessage() : "")
                        .sourceProvider(domain + "ExplainProvider")
                        .build();

                node.getSignals().put("message", reason.getMessage());
                node.getSignals().put("impact", reason.getImpact() != null ? reason.getImpact().name() : "LOW");
                node.getSignals().put("source", reason.getSource());
                nodes.add(node);
            }
        }
        return nodes;
    }

    Map<String, List<UnifiedExplainNode>> correlate(List<UnifiedExplainNode> nodes) {
        Map<String, List<UnifiedExplainNode>> grouped = new LinkedHashMap<>();

        for (UnifiedExplainNode node : nodes) {
            String theme = SIGNAL_THEMES.getOrDefault(node.getType(), "OTHER");
            grouped.computeIfAbsent(theme, k -> new ArrayList<>()).add(node);
        }

        return grouped;
    }

    String buildNarrative(Map<String, List<UnifiedExplainNode>> grouped,
                           List<UnifiedExplainNode> nodes, EntityType type) {
        StringBuilder sb = new StringBuilder();

        boolean hasFinancial = grouped.containsKey("FINANCIAL");
        boolean hasBehavior = grouped.containsKey("BEHAVIOR");
        boolean hasIdentity = grouped.containsKey("IDENTITY");
        boolean hasPreferences = grouped.containsKey("PREFERENCES");
        boolean hasOperations = grouped.containsKey("OPERATIONS");

        long highValueCount = nodes.stream()
                .filter(n -> HIGH_VALUE_SIGNALS.contains(n.getType()) && n.getWeight() > 0.5)
                .count();

        switch (type) {
            case CUSTOMER -> {
                if (hasFinancial && hasBehavior) {
                    sb.append("Client à forte valeur avec comportement d'achat régulier.");
                } else if (hasFinancial) {
                    sb.append("Client identifiable avec activité financière suivie.");
                } else if (hasBehavior) {
                    sb.append("Client avec comportement d'achat documenté.");
                } else {
                    sb.append("Client enregistré dans le système.");
                }
                if (hasPreferences) {
                    sb.append(" Préférences produits identifiées.");
                }
                if (highValueCount >= 2) {
                    sb.append(" Signaux convergents vers un profil à haute valeur.");
                }
            }
            case INVOICE -> {
                if (hasFinancial && hasOperations) {
                    sb.append("Facture liée à des opérations de stock et des règles de prix.");
                } else if (hasFinancial) {
                    sb.append("Facture avec trajectoire financière complète.");
                } else {
                    sb.append("Facture enregistrée dans le système.");
                }
            }
            case PRICING -> {
                sb.append("Décision de prix documentée");
                if (hasFinancial) sb.append(" avec impact sur les montants facturés");
                if (hasIdentity) sb.append(", liée au profil client");
                sb.append(".");
            }
            case STOCK -> {
                sb.append("Mouvement de stock enregistré");
                if (hasFinancial) sb.append(", corrélé à des flux facturés");
                sb.append(".");
            }
            default -> sb.append("Entité analysée via le système Explain.");
        }

        return sb.toString();
    }

    double computeCorrelationScore(List<UnifiedExplainNode> nodes) {
        if (nodes.isEmpty()) return 0.0;

        double totalWeight = nodes.stream().mapToDouble(UnifiedExplainNode::getWeight).sum();
        double maxPossible = nodes.size() * 1.0;
        return Math.min(totalWeight / Math.max(maxPossible, 1.0), 1.0);
    }

    public Optional<CrossDomainExplainResponse> explainSafe(String entityId, EntityType type) {
        return explainSafe(entityId, type, DecisionContext.current());
    }

    public Optional<CrossDomainExplainResponse> explainSafe(String entityId, EntityType type, DecisionContext ctx) {
        try {
            return Optional.of(explain(entityId, type, ctx));
        } catch (Exception e) {
            return Optional.empty();
        }
    }
}
