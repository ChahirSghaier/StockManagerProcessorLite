package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.stock.InventoryAdjustmentLineResponse;
import ch.sghaier.mystocky.dto.stock.InventoryAdjustmentResponse;
import ch.sghaier.mystocky.dto.stock.InventoryLineResponse;
import ch.sghaier.mystocky.inventory.application.adjustment.InventoryAdjustmentCommand;
import ch.sghaier.mystocky.inventory.application.adjustment.InventoryAdjustmentResult;
import ch.sghaier.mystocky.inventory.application.adjustment.InventoryAdjustmentUseCase;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.stock.InventoryQueryService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AdminInventoryController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdminInventoryControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private InventoryQueryService inventoryQueryService;
    @MockBean
    private InventoryAdjustmentUseCase inventoryAdjustment;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void getInventoryShouldReturn200() throws Exception {
        when(inventoryQueryService.getInventory("RESERVE"))
                .thenReturn(List.of(InventoryLineResponse.builder()
                        .productId("p-1")
                        .sku("SKU-001")
                        .label("Product SKU-001")
                        .expectedQuantity(new BigDecimal("10"))
                        .unit("piece")
                        .build()));

        mockMvc.perform(get("/api/admin/stock/inventory/RESERVE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].productId").value("p-1"))
                .andExpect(jsonPath("$[0].sku").value("SKU-001"))
                .andExpect(jsonPath("$[0].expectedQuantity").value(10));
    }

    @Test
    void adjustShouldReturn201() throws Exception {
        when(inventoryAdjustment.execute(any())).thenReturn(new InventoryAdjustmentResult(
                "inv-1", "RESERVE", List.of(new InventoryAdjustmentResult.Line(
                        "p-1", new BigDecimal("10"), new BigDecimal("8"),
                        new BigDecimal("-2"), "MISSING"))));

        String body = """
                {
                    "locationId": "RESERVE",
                    "idempotencyKey": "ik-001",
                    "items": [{"productId": "p-1", "countedQuantity": 8}]
                }
                """;

        mockMvc.perform(post("/api/admin/stock/inventory/adjust")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.adjustmentId").value("inv-1"))
                .andExpect(jsonPath("$.lines[0].productId").value("p-1"))
                .andExpect(jsonPath("$.lines[0].adjustmentType").value("MISSING"));
    }

    @Test
    void adjustShouldReturn400WhenIllegalArgument() throws Exception {
        when(inventoryAdjustment.execute(any(InventoryAdjustmentCommand.class)))
                .thenThrow(new IllegalArgumentException("locationId is required"));

        String body = """
                {
                    "items": [{"productId": "p-1", "countedQuantity": 5}]
                }
                """;

        mockMvc.perform(post("/api/admin/stock/inventory/adjust")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest());
    }
}
