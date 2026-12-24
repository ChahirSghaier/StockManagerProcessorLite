package ch.sghaier.mystocky.explain;

import java.util.ArrayList;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ExplainResponse {
    private String entityType;
    private String entityId;
    private String summary;
    private ConfidenceLevel confidence;

    @Builder.Default
    private List<ExplanationItem> reasons = new ArrayList<>();

    @Builder.Default
    private List<String> relatedEvents = new ArrayList<>();
}
