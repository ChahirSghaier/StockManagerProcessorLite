package ch.sghaier.mystocky.dto.crm;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CustomerAbcResponse {
    private List<CustomerAbcItemDTO> items;
    private AbcSummary summary;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AbcSummary {
        private long classACount;
        private long classBCount;
        private long classCCount;
        private double classAPercentOfTotal;
        private double classBPercentOfTotal;
        private double classCPercentOfTotal;
    }
}
