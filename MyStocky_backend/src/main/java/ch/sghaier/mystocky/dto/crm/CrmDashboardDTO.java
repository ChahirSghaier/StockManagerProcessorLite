package ch.sghaier.mystocky.dto.crm;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CrmDashboardDTO {
    private LocalDateTime generatedAt;
    private CrmKpiDTO kpis;
    private CustomerAbcResponse abcSegmentation;
    private List<RfmScoreDTO> rfmScores;
    private List<CrmRecommendationDTO> recommendations;
}
