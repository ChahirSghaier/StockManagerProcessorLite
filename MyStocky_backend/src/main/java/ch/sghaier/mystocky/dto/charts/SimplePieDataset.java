package ch.sghaier.mystocky.dto.charts;

import java.util.List;

public record SimplePieDataset(
        List<Integer> data,
        List<String> backgroundColor
) {}
