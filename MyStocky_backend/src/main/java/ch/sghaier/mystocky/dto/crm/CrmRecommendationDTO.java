package ch.sghaier.mystocky.dto.crm;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CrmRecommendationDTO {
    private Long customerId;
    private String customerName;
    private String action;
    private String priority;
    private int urgencyScore;
    private String reason;
    private String segment;
}
