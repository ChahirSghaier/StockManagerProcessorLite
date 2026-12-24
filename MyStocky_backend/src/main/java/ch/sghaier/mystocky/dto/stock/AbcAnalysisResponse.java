package ch.sghaier.mystocky.dto.stock;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AbcAnalysisResponse {
    private List<AbcItemDTO> items;
    private AbcSummaryDTO summary;
}
