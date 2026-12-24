package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.DashboardOptimizationSettingsJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaDashboardOptimizationSettingsRepository;
import ch.sghaier.mystocky.dto.dashboard.OptimizationSettingsRequest;
import ch.sghaier.mystocky.dto.dashboard.OptimizationSettingsResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DashboardOptimizationSettingsServiceTest {

    @Mock
    private JpaDashboardOptimizationSettingsRepository repository;

    @InjectMocks
    private DashboardOptimizationSettingsService service;

    @Test
    void getCurrentShouldCreateDefaultWhenSettingsMissing() {
        when(repository.findById(DashboardOptimizationSettingsJpa.DEFAULT_ID)).thenReturn(Optional.empty());
        when(repository.save(any(DashboardOptimizationSettingsJpa.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        OptimizationSettingsResponse response = service.getCurrent();

        assertNotNull(response);
        assertEquals(0.50d, response.getDemandWeightM0());
        assertEquals(0.30d, response.getDemandWeightM1());
        assertEquals(0.20d, response.getDemandWeightM2());
        assertEquals(1.15d, response.getDemandSafetyFactor());
        assertEquals(1500, response.getMaxOptimizationIterations());
        assertEquals(34d, response.getSettlementAmountScoreCap());
        assertEquals(2.4d, response.getSettlementOverdueScorePerDay());
        assertEquals(36d, response.getSettlementOverdueScoreCap());
        assertEquals(75, response.getSettlementThresholdCritique());
        assertEquals(55, response.getSettlementThresholdHaute());
        assertEquals(35, response.getSettlementThresholdMoyenne());
        assertEquals("system", response.getUpdatedBy());

        verify(repository).save(any(DashboardOptimizationSettingsJpa.class));
    }

    @Test
    void updateShouldPersistNewSettingsAndAuditUser() {
        DashboardOptimizationSettingsJpa existing = new DashboardOptimizationSettingsJpa();
        existing.setId(DashboardOptimizationSettingsJpa.DEFAULT_ID);
        existing.setDemandWeightM0(0.50);
        existing.setDemandWeightM1(0.30);
        existing.setDemandWeightM2(0.20);
        existing.setDemandSafetyFactor(1.15);
        existing.setOperationalCapacityFactor(0.85);
        existing.setProcurementBudgetFactor(0.85);
        existing.setCategoryCapacityFactor(0.75);
        existing.setMaxOptimizationIterations(1500);
        existing.setSettlementAmountScoreCap(34d);
        existing.setSettlementOverdueScorePerDay(2.4d);
        existing.setSettlementOverdueScoreCap(36d);
        existing.setSettlementStatusEnAttenteScore(24d);
        existing.setSettlementStatusPartiallyPaidScore(18d);
        existing.setSettlementStatusValidatedScore(14d);
        existing.setSettlementStatusOtherScore(8d);
        existing.setSettlementMissingDocumentPenalty(8d);
        existing.setSettlementThresholdCritique(75);
        existing.setSettlementThresholdHaute(55);
        existing.setSettlementThresholdMoyenne(35);
        existing.setUpdatedBy("system");

        OptimizationSettingsRequest request = OptimizationSettingsRequest.builder()
                .demandWeightM0(0.45)
                .demandWeightM1(0.35)
                .demandWeightM2(0.20)
                .demandSafetyFactor(1.30)
                .operationalCapacityFactor(0.90)
                .procurementBudgetFactor(0.80)
                .categoryCapacityFactor(0.70)
                .maxOptimizationIterations(1800)
                .settlementAmountScoreCap(42d)
                .settlementOverdueScorePerDay(3.2d)
                .settlementOverdueScoreCap(46d)
                .settlementStatusEnAttenteScore(30d)
                .settlementStatusPartiallyPaidScore(21d)
                .settlementStatusValidatedScore(16d)
                .settlementStatusOtherScore(10d)
                .settlementMissingDocumentPenalty(11d)
                .settlementThresholdCritique(78)
                .settlementThresholdHaute(60)
                .settlementThresholdMoyenne(38)
                .build();

        when(repository.findById(DashboardOptimizationSettingsJpa.DEFAULT_ID)).thenReturn(Optional.of(existing));
        when(repository.save(any(DashboardOptimizationSettingsJpa.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        OptimizationSettingsResponse response = service.update(request, "admin-1");

        assertNotNull(response);
        assertEquals(0.45d, response.getDemandWeightM0());
        assertEquals(0.35d, response.getDemandWeightM1());
        assertEquals(0.20d, response.getDemandWeightM2());
        assertEquals(1.30d, response.getDemandSafetyFactor());
        assertEquals(0.90d, response.getOperationalCapacityFactor());
        assertEquals(0.80d, response.getProcurementBudgetFactor());
        assertEquals(0.70d, response.getCategoryCapacityFactor());
        assertEquals(1800, response.getMaxOptimizationIterations());
        assertEquals(42d, response.getSettlementAmountScoreCap());
        assertEquals(3.2d, response.getSettlementOverdueScorePerDay());
        assertEquals(46d, response.getSettlementOverdueScoreCap());
        assertEquals(30d, response.getSettlementStatusEnAttenteScore());
        assertEquals(21d, response.getSettlementStatusPartiallyPaidScore());
        assertEquals(16d, response.getSettlementStatusValidatedScore());
        assertEquals(10d, response.getSettlementStatusOtherScore());
        assertEquals(11d, response.getSettlementMissingDocumentPenalty());
        assertEquals(78, response.getSettlementThresholdCritique());
        assertEquals(60, response.getSettlementThresholdHaute());
        assertEquals(38, response.getSettlementThresholdMoyenne());
        assertEquals("admin-1", response.getUpdatedBy());
        assertTrue(response.getUpdatedAt() != null);

        verify(repository).save(any(DashboardOptimizationSettingsJpa.class));
    }
}
