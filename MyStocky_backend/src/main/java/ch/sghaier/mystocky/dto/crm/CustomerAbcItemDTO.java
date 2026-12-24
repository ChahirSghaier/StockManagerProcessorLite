package ch.sghaier.mystocky.dto.crm;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CustomerAbcItemDTO {
    private Long customerId;
    private String customerName;
    private BigDecimal revenueTtc;
    private double revenuePercent;
    private double cumulativePercent;
    private String abcClass;
    private long invoiceCount;
    private BigDecimal averageTicket;
}
