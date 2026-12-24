package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.inventory.application.session.CreateInventorySessionCommand;
import ch.sghaier.mystocky.inventory.application.session.InventorySessionLineView;
import ch.sghaier.mystocky.inventory.application.session.InventorySessionPageView;
import ch.sghaier.mystocky.inventory.application.session.InventorySessionUseCase;
import ch.sghaier.mystocky.inventory.application.session.InventorySessionView;
import ch.sghaier.mystocky.inventory.application.session.RecordInventoryCountCommand;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = InventorySessionController.class)
@AutoConfigureMockMvc(addFilters = false)
class InventorySessionControllerHttpTest {
    private static final String SESSION_ID = "f2cfbb13-7934-4cea-a6ad-7ad584fd33ab";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @MockBean private InventorySessionUseCase inventorySessions;
    @MockBean private CurrentUserProvider currentUserProvider;
    @MockBean private JwtTokenProvider jwtTokenProvider;

    @Test
    void createMapsRequestToUseCaseAndReturnsEnrichedResponse() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("admin-1");
        when(inventorySessions.create(any(CreateInventorySessionCommand.class))).thenReturn(view("DRAFT"));

        mockMvc.perform(post("/api/admin/inventory/sessions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scope\":\"FULL\",\"scopeLocationCode\":null,\"notes\":\"audit\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sessionNumber").value("INV-1"))
                .andExpect(jsonPath("$.createdByName").value("Admin One"))
                .andExpect(jsonPath("$.lines[0].label").value("Product One"))
                .andExpect(jsonPath("$.lines[0].sku").value("SKU-1"));
    }

    @Test
    void openReturnsUpdatedSession() throws Exception {
        when(inventorySessions.open(SESSION_ID)).thenReturn(view("OPEN"));
        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/open", SESSION_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"));
    }

    @Test
    void recordCountMapsExactRequestFieldsToUseCase() throws Exception {
        when(inventorySessions.recordCount(any(RecordInventoryCountCommand.class))).thenReturn(view("COUNTING"));
        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/record-count", SESSION_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"productId\":\"product-1\",\"unit\":\"piece\",\"countedQuantity\":7}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lines[0].countedQuantity").value(7))
                .andExpect(jsonPath("$.lines[0].difference").value(-3));
    }

    @Test
    void submitAndApproveUseDedicatedUseCaseOperations() throws Exception {
        when(inventorySessions.submit(SESSION_ID)).thenReturn(view("REVIEW"));
        when(inventorySessions.approve(SESSION_ID)).thenReturn(view("APPROVED"));

        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/submit", SESSION_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVIEW"));
        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/approve", SESSION_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
    }

    @Test
    void cancelMapsReasonThroughUseCase() throws Exception {
        when(inventorySessions.cancel(SESSION_ID, "count cancelled")).thenReturn(view("CANCELLED"));
        mockMvc.perform(post("/api/admin/inventory/sessions/{id}/cancel", SESSION_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"count cancelled\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void notFoundIsReturnedAs404() throws Exception {
        when(inventorySessions.get(anyString())).thenThrow(new NotFoundException("Session not found"));
        mockMvc.perform(get("/api/admin/inventory/sessions/{id}", SESSION_ID))
                .andExpect(status().isNotFound());
    }

    @Test
    void listMapsApplicationPageToRestPage() throws Exception {
        when(inventorySessions.list(0, 20)).thenReturn(
                new InventorySessionPageView(List.of(view("DRAFT")), 0, 20, 1, 1, false, false));
        mockMvc.perform(get("/api/admin/inventory/sessions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(SESSION_ID))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.hasNext").value(false));
    }

    private static InventorySessionView view(String status) {
        InventorySessionLineView line = new InventorySessionLineView(
                "511f62fb-b919-440b-8d4c-21b6d6f2fc12", "product-1", "Product One", "SKU-1",
                "STORE-A", "piece", new BigDecimal("10"), new BigDecimal("7"), new BigDecimal("-3"),
                "count", LocalDateTime.parse("2026-10-05T10:00:00"), "admin-1", "COUNTED");
        return new InventorySessionView(
                SESSION_ID, "INV-1", status, "FULL", "STORE-A", "admin-1", "Admin One",
                null, null, null, null, null,
                new BigDecimal("10"), new BigDecimal("7"), new BigDecimal("-3"), "audit",
                LocalDateTime.parse("2026-10-05T09:00:00"), LocalDateTime.parse("2026-10-05T10:00:00"),
                List.of(line));
    }
}
