package ch.sghaier.mystocky.dto.charts;

import java.util.List;

public record RevenueDataset(
        String label,
        List<Double> data,
        String borderColor,
        String backgroundColor
) {}
