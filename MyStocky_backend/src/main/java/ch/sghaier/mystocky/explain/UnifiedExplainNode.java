package ch.sghaier.mystocky.explain;

import java.util.HashMap;
import java.util.Map;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UnifiedExplainNode {
    private String domain;
    private String entityId;
    private String type;
    private double weight;
    private String message;
    private String sourceProvider;

    @Builder.Default
    private Map<String, Object> signals = new HashMap<>();
}
