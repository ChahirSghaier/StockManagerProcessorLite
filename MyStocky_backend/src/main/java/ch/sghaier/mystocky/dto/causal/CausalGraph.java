package ch.sghaier.mystocky.dto.causal;

import java.util.List;
import java.util.Map;

public record CausalGraph(
    String rootIntentId,
    int depth,
    List<GraphNode> nodes,
    List<GraphEdge> edges
) {
    public record GraphNode(String id, String type, String label, Map<String, Object> metadata) {}
    public record GraphEdge(String from, String to, String relation) {}
}
