package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.dashboard.ComplianceCheckResultDTO;
import ch.sghaier.mystocky.dto.dashboard.ComplianceTotalsDTO;
import ch.sghaier.mystocky.dto.dashboard.ConstraintDiagnosticDTO;
import ch.sghaier.mystocky.dto.dashboard.DashboardAggregateResponse;
import ch.sghaier.mystocky.dto.dashboard.DashboardResponse;
import ch.sghaier.mystocky.dto.dashboard.EInvoiceComplianceHealthResponse;
import ch.sghaier.mystocky.dto.dashboard.OptimizationLineDTO;
import ch.sghaier.mystocky.dto.dashboard.ProfitOptimizationDTO;
import ch.sghaier.mystocky.dto.dashboard.SettlementPriorityInvoiceResponse;
import ch.sghaier.mystocky.services.DashboardAggregateService;
import ch.sghaier.mystocky.services.DashboardComplianceService;
import ch.sghaier.mystocky.services.DashboardFinancialService;
import ch.sghaier.mystocky.services.DashboardStockHealthService;
import ch.sghaier.mystocky.services.IDashboardService;
import ch.sghaier.mystocky.services.ProductAnalyticsQueryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = DashboardController.class)
@AutoConfigureMockMvc(addFilters = false)
class DashboardControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private IDashboardService dashboardService;

    @MockBean
    private DashboardComplianceService dashboardComplianceService;

    @MockBean
    private DashboardFinancialService dashboardFinancialService;

    @MockBean
    private DashboardStockHealthService dashboardStockHealthService;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;
    @MockBean
    private DashboardAggregateService dashboardAggregateService;
    @MockBean
    private ProductAnalyticsQueryService productAnalyticsQueryService;

    @Test
    void getDashboardDataShouldExposeOptimizationExplainPlan() throws Exception {
        DashboardResponse response = DashboardResponse.builder()
                .profitOptimization(ProfitOptimizationDTO.builder()
                        .demandEstimationMethod("Weighted moving average")
                        .optimizationModel("Simplex linear program")
                        .solverUsed("SimplexSolver")
                        .operationalCapacity(new BigDecimal("120.00"))
                        .capacityUsed(new BigDecimal("118.50"))
                        .procurementBudget(new BigDecimal("3500.00"))
                        .budgetUsed(new BigDecimal("3440.00"))
                        .maxExpectedProfit(new BigDecimal("980.00"))
                        .recommendedMix(List.of(
                                OptimizationLineDTO.builder()
                                        .produitId("prod-1")
                                        .nomProduit("Huile")
                                        .quantiteOptimale(new BigDecimal("25.00"))
                                        .expectedProfit(new BigDecimal("130.00"))
                                        .build()
                        ))
                        .constraintDiagnostics(List.of(
                                ConstraintDiagnosticDTO.builder()
                                        .name("Capacite operationnelle")
                                        .used(new BigDecimal("118.50"))
                                        .limit(new BigDecimal("120.00"))
                                        .slack(new BigDecimal("1.50"))
                                        .saturationPercent(98.75)
                                        .active(false)
                                        .build()
                        ))
                        .assumptions(List.of("Backtest base sur les 3 derniers mois"))
                        .build())
                .build();

        when(dashboardService.getDashboardData()).thenReturn(response);

        mockMvc.perform(get("/api/dashboard"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profitOptimization.solverUsed").value("SimplexSolver"))
                .andExpect(jsonPath("$.profitOptimization.constraintDiagnostics[0].name").value("Capacite operationnelle"))
                .andExpect(jsonPath("$.profitOptimization.constraintDiagnostics[0].saturationPercent").value(98.75));
    }

    @Test
    void getAggregateShouldForwardPeriodParam() throws Exception {
        DashboardAggregateResponse response = DashboardAggregateResponse.builder()
                .totalProducts(12L)
                .totalStockValue(3400L)
                .build();

        when(dashboardAggregateService.getAggregate("quarter")).thenReturn(response);

        mockMvc.perform(get("/api/dashboard/aggregate")
                        .param("period", "quarter"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalProducts").value(12))
                .andExpect(jsonPath("$.totalStockValue").value(3400));

        verify(dashboardAggregateService).getAggregate("quarter");
    }

    @Test
    void getSettlementPrioritiesShouldReturnPrioritizedInvoices() throws Exception {
        List<SettlementPriorityInvoiceResponse> response = List.of(
                SettlementPriorityInvoiceResponse.builder()
                        .id("fac-1")
                        .invoiceNumber("INV-001")
                        .supplier("Fournisseur A")
                        .status("EN_ATTENTE")
                        .remainingAmount(new BigDecimal("540.250"))
                        .dueDate(LocalDate.of(2026, 2, 10))
                        .overdueDays(12)
                        .hasDocument(true)
                        .priorityScore(86)
                        .priorityLevel("critique")
                        .reason("Echeance depassee de 12 jour(s) | Reste 540.250 TND")
                        .build()
        );

        when(dashboardComplianceService.getSettlementPriorities(5, "7d")).thenReturn(response);

        mockMvc.perform(get("/api/dashboard/settlement-priorities").param("limit", "5").param("period", "7d"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].invoiceNumber").value("INV-001"))
                .andExpect(jsonPath("$[0].priorityScore").value(86))
                .andExpect(jsonPath("$[0].priorityLevel").value("critique"));
    }

    @Test
    void getEInvoiceComplianceHealthShouldReturnBackendPayload() throws Exception {
        EInvoiceComplianceHealthResponse response = EInvoiceComplianceHealthResponse.builder()
                .score(82)
                .level("Bon")
                .source("backend")
                .checkedAt(LocalDateTime.of(2026, 2, 22, 18, 0))
                .checks(List.of(
                        ComplianceCheckResultDTO.builder()
                                .key("reference")
                                .label("Reference facture renseignee")
                                .status("ok")
                                .score(90)
                                .detail("Couverture 9/10 facture(s).")
                                .build()
                ))
                .warnings(List.of())
                .settlementActionRequired(true)
                .settlementRoute("/admin/invoices")
                .settlementReason("Factures en attente detectees")
                .totals(ComplianceTotalsDTO.builder()
                        .invoices(10)
                        .withDocument(8)
                        .withReference(9)
                        .pending(1)
                        .paid(5)
                        .ocrValidated(6)
                        .build())
                .build();

        when(dashboardComplianceService.getEInvoiceComplianceHealth("quarter")).thenReturn(response);

        mockMvc.perform(get("/api/dashboard/einvoice-compliance-health").param("period", "quarter"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("backend"))
                .andExpect(jsonPath("$.checks[0].key").value("reference"))
                .andExpect(jsonPath("$.totals.invoices").value(10))
                .andExpect(jsonPath("$.settlementActionRequired").value(true))
                .andExpect(jsonPath("$.settlementRoute").value("/admin/invoices"));

        mockMvc.perform(get("/api/dashboard/einvoice-compliance").param("periode", "quarter"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("backend"));
    }
}
