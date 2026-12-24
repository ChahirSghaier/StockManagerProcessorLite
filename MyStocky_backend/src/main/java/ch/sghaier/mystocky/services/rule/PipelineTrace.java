package ch.sghaier.mystocky.services.rule;

import java.time.Instant;

public record PipelineTrace(
    int step,
    String phase,
    String source,
    String message,
    Instant timestamp
) {}
