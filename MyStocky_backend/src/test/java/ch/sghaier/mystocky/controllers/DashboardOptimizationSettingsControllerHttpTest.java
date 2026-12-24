package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.dashboard.OptimizationSettingsRequest;
import ch.sghaier.mystocky.dto.dashboard.OptimizationSettingsResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.DashboardOptimizationSettingsService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = DashboardOptimizationSettingsController.class)
@AutoConfigureMockMvc(addFilters = false)
class DashboardOptimizationSettingsControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private DashboardOptimizationSettingsService settingsService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void getSettingsShouldReturnCurrentConfiguration() throws Exception {
        OptimizationSettingsResponse response = OptimizationSettingsResponse.builder()
                .demandWeightM0(0.50)
                .demandWeightM1(0.30)
                .demandWeightM2(0.20)
                .demandSafetyFactor(1.15)
                .operationalCapacityFactor(0.85)
                .procurementBudgetFactor(0.85)
                .categoryCapacityFactor(0.75)
                .maxOptimizationIterations(1500)
                .settlementAmountScoreCap(34d)
                .settlementOverdueScorePerDay(2.4d)
                .settlementOverdueScoreCap(36d)
                .settlementThresholdCritique(75)
                .settlementThresholdHaute(55)
                .settlementThresholdMoyenne(35)
                .updatedBy("system")
                .updatedAt(LocalDateTime.now())
                .build();

        when(settingsService.getCurrent()).thenReturn(response);

        mockMvc.perform(get("/api/admin/dashboard/optimization-settings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.demandWeightM0").value(0.5))
                .andExpect(jsonPath("$.procurementBudgetFactor").value(0.85))
                .andExpect(jsonPath("$.settlementAmountScoreCap").value(34.0))
                .andExpect(jsonPath("$.settlementThresholdCritique").value(75))
                .andExpect(jsonPath("$.maxOptimizationIterations").value(1500));
    }

    @Test
    void updateSettingsShouldUseCurrentUserAndPersistPayload() throws Exception {
        OptimizationSettingsRequest request = OptimizationSettingsRequest.builder()
                .demandWeightM0(0.45)
                .demandWeightM1(0.35)
                .demandWeightM2(0.20)
                .demandSafetyFactor(1.20)
                .operationalCapacityFactor(0.90)
                .procurementBudgetFactor(0.80)
                .categoryCapacityFactor(0.70)
                .maxOptimizationIterations(1800)
                .settlementAmountScoreCap(40d)
                .settlementOverdueScorePerDay(3d)
                .settlementOverdueScoreCap(45d)
                .settlementStatusEnAttenteScore(28d)
                .settlementStatusPartiallyPaidScore(20d)
                .settlementStatusValidatedScore(16d)
                .settlementStatusOtherScore(9d)
                .settlementMissingDocumentPenalty(10d)
                .settlementThresholdCritique(80)
                .settlementThresholdHaute(60)
                .settlementThresholdMoyenne(40)
                .build();

        OptimizationSettingsResponse response = OptimizationSettingsResponse.builder()
                .demandWeightM0(0.45)
                .demandWeightM1(0.35)
                .demandWeightM2(0.20)
                .demandSafetyFactor(1.20)
                .operationalCapacityFactor(0.90)
                .procurementBudgetFactor(0.80)
                .categoryCapacityFactor(0.70)
                .maxOptimizationIterations(1800)
                .settlementAmountScoreCap(40d)
                .settlementOverdueScorePerDay(3d)
                .settlementOverdueScoreCap(45d)
                .settlementStatusEnAttenteScore(28d)
                .settlementStatusPartiallyPaidScore(20d)
                .settlementStatusValidatedScore(16d)
                .settlementStatusOtherScore(9d)
                .settlementMissingDocumentPenalty(10d)
                .settlementThresholdCritique(80)
                .settlementThresholdHaute(60)
                .settlementThresholdMoyenne(40)
                .updatedBy("admin-1")
                .updatedAt(LocalDateTime.now())
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("admin-1");
        when(settingsService.update(any(OptimizationSettingsRequest.class), eq("admin-1"))).thenReturn(response);

        mockMvc.perform(put("/api/admin/dashboard/optimization-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.demandWeightM0").value(0.45))
                .andExpect(jsonPath("$.operationalCapacityFactor").value(0.9))
                .andExpect(jsonPath("$.settlementThresholdHaute").value(60))
                .andExpect(jsonPath("$.updatedBy").value("admin-1"));

        verify(settingsService).update(any(OptimizationSettingsRequest.class), eq("admin-1"));
    }

    @Test
    void updateSettingsShouldRejectInvalidPayload() throws Exception {
        OptimizationSettingsRequest invalidRequest = OptimizationSettingsRequest.builder()
                .demandWeightM0(0.45)
                .demandWeightM1(0.35)
                .demandWeightM2(0.20)
                .demandSafetyFactor(1.20)
                .operationalCapacityFactor(0.90)
                .procurementBudgetFactor(0.80)
                .categoryCapacityFactor(0.70)
                .maxOptimizationIterations(10)
                .build();

        mockMvc.perform(put("/api/admin/dashboard/optimization-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidRequest)))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(settingsService);
    }
}
