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
public class RfmScoreDTO {
    private Long customerId;
    private String customerName;
    private int recencyScore;
    private int frequencyScore;
    private int monetaryScore;
    private int rfmTotal;
    private String rfmSegment;
    private long daysSinceLastPurchase;
    private long invoiceCount;
    private BigDecimal revenueTtc;
}
