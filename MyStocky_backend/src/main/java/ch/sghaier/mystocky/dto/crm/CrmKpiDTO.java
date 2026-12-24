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
public class CrmKpiDTO {
    private long activeCustomers30d;
    private long activeCustomers90d;
    private long totalCustomers;
    private BigDecimal revenue30d;
    private BigDecimal revenue90d;
    private BigDecimal averageTicket90d;
    private BigDecimal purchaseFrequency90d;
    private BigDecimal retentionRate90d;
    private long newCustomers90d;
    private long inactiveCustomers90d;
}
