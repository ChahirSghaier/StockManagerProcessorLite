package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.stock.WarehouseLocationLine;
import ch.sghaier.mystocky.dto.stock.WarehouseSummaryResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.stock.StockLocationDashboardService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AdminStockDashboardController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdminStockDashboardControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private StockLocationDashboardService dashboardService;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void getWarehouseSummaryShouldReturn200() throws Exception {
        when(dashboardService.getWarehouseSummary("MAG"))
                .thenReturn(WarehouseSummaryResponse.builder()
                        .warehouse("MAG")
                        .label("Magasin Principal")
                        .locations(List.of(
                                WarehouseLocationLine.builder()
                                        .locationId("RESERVE")
                                        .label("Reserve")
                                        .quantity(500.0)
                                        .build(),
                                WarehouseLocationLine.builder()
                                        .locationId("RAYON-A")
                                        .label("Rayon A")
                                        .quantity(200.0)
                                        .build()
                        ))
                        .build());

        mockMvc.perform(get("/api/admin/stock/warehouses/MAG/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.warehouse").value("MAG"))
                .andExpect(jsonPath("$.locations[0].quantity").value(500.0))
                .andExpect(jsonPath("$.locations[1].locationId").value("RAYON-A"));
    }
}
