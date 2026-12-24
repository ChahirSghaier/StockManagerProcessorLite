package ch.sghaier.mystocky.decision;

import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DecisionTimelineResponse {
    private String entityType;
    private String entityId;
    private String fromDate;
    private String toDate;

    @Builder.Default
    private List<DecisionTimelineChange> changes = List.of();

    private int appearedCount;
    private int disappearedCount;
    private int escalatedCount;
    private int deEscalatedCount;
    private int unchangedCount;
}
