package ch.sghaier.mystocky.dto.stock;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RecommendationSummary {
    private long total;
    private long reorder;
    private long liquidate;
    private long discontinue;
    private long promote;
    private long monitor;
    private long star;
}
