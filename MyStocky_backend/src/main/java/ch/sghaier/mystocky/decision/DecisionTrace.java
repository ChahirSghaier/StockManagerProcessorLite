package ch.sghaier.mystocky.decision;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DecisionTrace {
    private String key;
    private Object value;
    private String source;
}
