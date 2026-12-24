package ch.sghaier.mystocky.explain;

import java.time.LocalDate;

public record DecisionContext(LocalDate asOf) {
    public static DecisionContext current() {
        return new DecisionContext(null);
    }

    public boolean isReplay() {
        return asOf != null;
    }
}
