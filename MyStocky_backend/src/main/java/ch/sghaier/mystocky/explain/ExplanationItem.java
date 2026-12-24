package ch.sghaier.mystocky.explain;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ExplanationItem {
    private String domain;
    private String message;
    private String source;
    private ImpactLevel impact;
}
