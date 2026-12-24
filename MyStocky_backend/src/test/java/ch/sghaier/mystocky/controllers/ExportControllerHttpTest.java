package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.export.dto.ExportFormat;
import ch.sghaier.mystocky.export.dto.ExportType;
import ch.sghaier.mystocky.export.dto.FactureReceiptCriteria;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;
import ch.sghaier.mystocky.export.service.ExportService;
import ch.sghaier.mystocky.export.service.ThermalReceiptArtifactService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.facture.FactureService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ExportController.class)
@AutoConfigureMockMvc(addFilters = false)
class ExportControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private ExportService exportService;

    @MockBean
    private ThermalReceiptArtifactService thermalReceiptArtifactService;

    @MockBean
    private FactureService factureService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void exportFacturesShouldRejectNonAdminUser() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);

        mockMvc.perform(post("/api/export/factures")
                        .param("format", "PDF")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        verify(exportService, never()).export(any(), any(), any());
    }

    @Test
    void exportAuditsShouldReturnAttachmentForAdmin() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        when(exportService.export(eq(ExportType.AUDIT), eq(ExportFormat.EXCEL), any()))
                .thenReturn(new byte[]{1, 2, 3});

        mockMvc.perform(post("/api/export/audits")
                        .param("format", "EXCEL")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", "attachment; filename=myStocky-audits.xlsx"));

        verify(exportService).export(eq(ExportType.AUDIT), eq(ExportFormat.EXCEL), any());
    }

    @Test
    void exportReceiptShouldReturnPdfAttachmentForAgent() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(exportService.export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any()))
                .thenReturn(new byte[]{7, 8, 9});

        mockMvc.perform(post("/api/export/factures/fact-1/receipt")
                        .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new ReceiptRequest(true, "Test note"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", "attachment; filename=myStocky-facture-fact-1.pdf"));

        verify(exportService).export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any());
        verify(factureService).getFactureByIdForAgent("fact-1", "agent-a");
    }

    @Test
    void exportReceiptShouldAllowAdmin() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        when(exportService.export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any()))
                .thenReturn(new byte[]{4, 5, 6});

        mockMvc.perform(post("/api/export/factures/fact-2/receipt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReceiptRequest(false, null, ReceiptLanguage.EN))))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", "attachment; filename=myStocky-facture-fact-2.pdf"));

        verify(exportService).export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any());
    }

    @Test
    void exportReceiptShouldAcceptIncludeQRAliasFromPayload() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(exportService.export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any()))
                .thenReturn(new byte[]{9, 9, 9});

        mockMvc.perform(post("/api/export/factures/fact-42/receipt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "includeQR", true,
                                "notes", "Alias payload",
                                "language", "ar"
                        ))))
                .andExpect(status().isOk());

        ArgumentCaptor<FactureReceiptCriteria> criteriaCaptor = ArgumentCaptor.forClass(FactureReceiptCriteria.class);
        verify(exportService).export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), criteriaCaptor.capture());

        FactureReceiptCriteria criteria = criteriaCaptor.getValue();
        assertEquals("fact-42", criteria.getFactureId());
        assertTrue(Boolean.TRUE.equals(criteria.getIncludeQr()));
        assertEquals("Alias payload", criteria.getNotes());
        assertEquals(ReceiptLanguage.AR, criteria.getLanguage());
    }

    @Test
    void exportReceiptShouldRejectUserWithoutAgentOrAdminRole() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(currentUserProvider.hasRole("AGENT")).thenReturn(false);

        mockMvc.perform(post("/api/export/factures/fact-1/receipt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ReceiptRequest(true, "Test note"))))
                .andExpect(status().isForbidden());

        verify(exportService, never()).export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any());
    }

    @Test
    void exportReceiptShouldRejectMissingLanguage() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);

        mockMvc.perform(post("/api/export/factures/fact-1/receipt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"includeQr\":true}"))
                .andExpect(status().isBadRequest());

        verify(exportService, never()).export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any());
    }

    @Test
    void exportReceiptShouldRejectUnsupportedLanguage() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);

        mockMvc.perform(post("/api/export/factures/fact-1/receipt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"includeQr\":true,\"language\":\"de\"}"))
                .andExpect(status().isBadRequest());

        verify(exportService, never()).export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any());
    }

    @Test
    void thermalDownloadsShouldAllowOwnedReceiptWithoutPrinter() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(thermalReceiptArtifactService.exportPdf("fact-1", ReceiptLanguage.FR, 58))
                .thenReturn(new byte[]{1, 2, 3});
        when(thermalReceiptArtifactService.exportEscPos("fact-1", ReceiptLanguage.AR, 80))
                .thenReturn(new byte[]{4, 5, 6});

        mockMvc.perform(post("/api/export/factures/fact-1/receipt/thermal.pdf")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"fr\",\"paperWidthMm\":58}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", "attachment; filename=receipt-fact-1-58mm.pdf"));

        mockMvc.perform(post("/api/export/factures/fact-1/receipt/thermal.escpos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"ar\",\"paperWidthMm\":80}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", "attachment; filename=receipt-fact-1-80mm.escpos"));

        verify(factureService, org.mockito.Mockito.times(2)).getFactureByIdForAgent("fact-1", "agent-a");
        verify(thermalReceiptArtifactService).exportPdf("fact-1", ReceiptLanguage.FR, 58);
        verify(thermalReceiptArtifactService).exportEscPos("fact-1", ReceiptLanguage.AR, 80);
    }

    @Test
    void allReceiptExportsShouldRejectAnotherAgentsInvoice() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        doThrow(new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND))
                .when(factureService).getFactureByIdForAgent("invoice-from-agent-b", "agent-a");
        String body = "{\"includeQr\":true,\"language\":\"en\",\"paperWidthMm\":58}";

        mockMvc.perform(post("/api/export/factures/invoice-from-agent-b/receipt")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/export/factures/invoice-from-agent-b/receipt/thermal.pdf")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/export/factures/invoice-from-agent-b/receipt/thermal.escpos")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound());

        verify(factureService, org.mockito.Mockito.times(3))
                .getFactureByIdForAgent("invoice-from-agent-b", "agent-a");
        verify(exportService, never()).export(eq(ExportType.FACTURE_RECEIPT), eq(ExportFormat.PDF), any());
        verify(thermalReceiptArtifactService, never()).exportPdf(
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.any(ch.sghaier.mystocky.export.dto.ReceiptLanguage.class),
                org.mockito.ArgumentMatchers.anyInt());
        verify(thermalReceiptArtifactService, never()).exportEscPos(
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.any(ch.sghaier.mystocky.export.dto.ReceiptLanguage.class),
                org.mockito.ArgumentMatchers.anyInt());
    }

    private record ReceiptRequest(boolean includeQr, String notes, ReceiptLanguage language) {
        private ReceiptRequest(boolean includeQr, String notes) {
            this(includeQr, notes, ReceiptLanguage.FR);
        }
    }
}
