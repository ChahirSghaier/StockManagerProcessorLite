package ch.sghaier.mystocky.dto.setup;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SetupOperationsRequest {
    private Integer invoiceReminderDelayDays;
    private Integer paymentGracePeriodDays;
    private Integer stockAlertThreshold;
    private Boolean offlineFirst;
    private Boolean multiLocation;
}
