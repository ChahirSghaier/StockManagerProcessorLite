package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.reports.ReportPreviewCriteria;
import ch.sghaier.mystocky.dto.reports.ReportPreviewResponse;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.services.ReportPreviewService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ReportsController.class)
@AutoConfigureMockMvc(addFilters = false)
class ReportsControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ReportPreviewService reportPreviewService;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void previewWithoutParams_buildsDefaultCriteria() throws Exception {
        when(reportPreviewService.buildPreview(any())).thenReturn(ReportPreviewResponse.builder().build());

        mockMvc.perform(get("/api/reports/preview")).andExpect(status().isOk());

        ArgumentCaptor<ReportPreviewCriteria> captor = ArgumentCaptor.forClass(ReportPreviewCriteria.class);
        verify(reportPreviewService).buildPreview(captor.capture());
        ReportPreviewCriteria criteria = captor.getValue();
        assertThat(criteria.getSalesDateFrom()).isNull();
        assertThat(criteria.getSalesDateTo()).isNull();
        assertThat(criteria.getSalesStatus()).isNull();
        assertThat(criteria.getProductsActiveOnly()).isNull();
        assertThat(criteria.getProductsStockMin()).isNull();
        assertThat(criteria.getAuditAction()).isNull();
    }

    @Test
    void previewForwardsEveryFilterToTheService() throws Exception {
        when(reportPreviewService.buildPreview(any())).thenReturn(ReportPreviewResponse.builder().build());

        mockMvc.perform(get("/api/reports/preview")
                        .param("salesDateFrom", "2026-08-01")
                        .param("salesDateTo", "2026-08-15")
                        .param("salesStatus", "PAYEE")
                        .param("productsActiveOnly", "false")
                        .param("productsStockMin", "7")
                        .param("auditDateFrom", "2026-07-01")
                        .param("auditDateTo", "2026-08-25")
                        .param("auditAction", "DELETE"))
                .andExpect(status().isOk());

        ArgumentCaptor<ReportPreviewCriteria> captor = ArgumentCaptor.forClass(ReportPreviewCriteria.class);
        verify(reportPreviewService).buildPreview(captor.capture());
        ReportPreviewCriteria criteria = captor.getValue();
        assertThat(criteria.getSalesDateFrom()).isEqualTo(LocalDate.of(2026, 8, 1));
        assertThat(criteria.getSalesDateTo()).isEqualTo(LocalDate.of(2026, 8, 15));
        assertThat(criteria.getSalesStatus()).isEqualTo(FactureStatus.PAYEE);
        assertThat(criteria.getProductsActiveOnly()).isFalse();
        assertThat(criteria.getProductsStockMin()).isEqualTo(7);
        assertThat(criteria.getAuditDateFrom()).isEqualTo(LocalDate.of(2026, 7, 1));
        assertThat(criteria.getAuditDateTo()).isEqualTo(LocalDate.of(2026, 8, 25));
        assertThat(criteria.getAuditAction()).isEqualTo("DELETE");
    }

    @Test
    void previewRejectsUnknownStatusValue() throws Exception {
        mockMvc.perform(get("/api/reports/preview").param("salesStatus", "NOT_A_STATUS"))
                .andExpect(status().isBadRequest());

        verify(reportPreviewService, never()).buildPreview(any());
    }
}
