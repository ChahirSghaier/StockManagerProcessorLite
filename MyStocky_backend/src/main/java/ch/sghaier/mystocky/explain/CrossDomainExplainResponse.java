package ch.sghaier.mystocky.explain;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CrossDomainExplainResponse {
    private String entityType;
    private String entityId;
    private String summary;
    private double correlationScore;

    @Builder.Default
    private List<UnifiedExplainNode> nodes = new ArrayList<>();

    @Builder.Default
    private List<String> correlatedSignals = new ArrayList<>();

    @Builder.Default
    private Map<String, List<UnifiedExplainNode>> groupedByTheme = new LinkedHashMap<>();
}
