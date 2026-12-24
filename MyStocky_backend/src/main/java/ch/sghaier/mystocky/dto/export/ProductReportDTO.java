package ch.sghaier.mystocky.dto.export;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductReportDTO {
    private String periodLabel;
    private int days;
    private List<ProductLine> topSelling;
    private List<ProductLine> slowMovers;
    private List<ProductLine> deadStock;
    private List<CategoryLine> categoryBreakdown;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProductLine {
        private String productId;
        private String productName;
        private double qtySold;
        private double revenueTtc;
        private double grossProfitHt;
        private double marginRate;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CategoryLine {
        private String categoryId;
        private double revenueTtc;
        private double grossProfitHt;
        private double qtySold;
    }
}
