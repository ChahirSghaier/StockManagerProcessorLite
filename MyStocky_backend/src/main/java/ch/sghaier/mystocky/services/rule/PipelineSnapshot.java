package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.ProductContext;

import java.time.Instant;

public record PipelineSnapshot(
    int step,
    String phase,
    ProductContext context,
    Instant timestamp
) {}
