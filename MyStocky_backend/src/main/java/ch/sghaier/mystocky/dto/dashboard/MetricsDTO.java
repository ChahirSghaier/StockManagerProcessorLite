package ch.sghaier.mystocky.dto.dashboard;


import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MetricsDTO {
    private Double productsChangePercent;
    private Double stockChangePercent;
    private Double invoicesChangePercent;
    private Double revenueChangePercent;

    private Double salesInvoicesChangePercent;
    private Double purchaseInvoicesChangePercent;
    private Double grossProfitChangePercent;
}
