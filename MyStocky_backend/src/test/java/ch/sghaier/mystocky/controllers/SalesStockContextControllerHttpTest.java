package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.stock.SalesStockContextResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = SalesStockContextController.class)
@AutoConfigureMockMvc(addFilters = false)
class SalesStockContextControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private SalesStockLocationResolver salesStockLocationResolver;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void shouldReturnStockContext() throws Exception {
        when(salesStockLocationResolver.getSalesContext())
                .thenReturn(SalesStockContextResponse.builder()
                        .locationId("loc-1")
                        .locationCode("MAG-STORE")
                        .label("Magasin principal")
                        .build());

        mockMvc.perform(get("/api/sales/stock-location"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locationCode").value("MAG-STORE"))
                .andExpect(jsonPath("$.label").value("Magasin principal"));
    }

    @Test
    void shouldReturnFallbackWhenNoWarehouse() throws Exception {
        when(salesStockLocationResolver.getSalesContext())
                .thenReturn(SalesStockContextResponse.builder()
                        .locationCode("ENTREPOT_A")
                        .label("ENTREPOT_A")
                        .build());

        mockMvc.perform(get("/api/sales/stock-location"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locationCode").value("ENTREPOT_A"));
    }
}
