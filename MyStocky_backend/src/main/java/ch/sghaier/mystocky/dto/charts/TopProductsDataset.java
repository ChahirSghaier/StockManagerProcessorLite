package ch.sghaier.mystocky.dto.charts;

import java.util.List;

public record TopProductsDataset(
        String label,
        List<Integer> data,
        String backgroundColor
) {}
