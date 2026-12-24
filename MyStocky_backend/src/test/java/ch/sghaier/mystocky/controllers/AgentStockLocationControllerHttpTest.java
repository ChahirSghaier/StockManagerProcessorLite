package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.produit.DefaultLocationResponse;
import ch.sghaier.mystocky.dto.produit.LocationTreeResponse;
import ch.sghaier.mystocky.dto.produit.CommercialUnitPriceResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationProductQuantityResponse;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.services.produit.LocationTreeService;
import ch.sghaier.mystocky.services.produit.StockLocationAdminService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AgentStockLocationController.class)
@AutoConfigureMockMvc(addFilters = false)
@Import(ProductPricingResponseProjector.class)
class AgentStockLocationControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private StockLocationAdminService stockLocationAdminService;

    @MockBean
    private LocationTreeService locationTreeService;

    @MockBean
    private DefaultLocationResolver defaultLocationResolver;

    @MockBean
    private MoneyV2ProductPricingUseCase moneyV2ProductPricingUseCase;

    @MockBean
    private ProductUnitPricingUseCase productUnitPricingUseCase;

    @Test
    void getDefaultLocation_returnsResolvedDefaultForAgent() throws Exception {
        when(defaultLocationResolver.getDefaultLocationCode()).thenReturn("MAGASIN");
        StockLocationJpa magasin = new StockLocationJpa();
        magasin.setCode("MAGASIN");
        magasin.setLabel("Magasin Principal");
        when(stockLocationAdminService.findByCode("MAGASIN")).thenReturn(magasin);

        mockMvc.perform(get("/api/agent/stock/locations/default"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("MAGASIN"))
                .andExpect(jsonPath("$.label").value("Magasin Principal"));
    }

    @Test
    void getDefaultLocation_fallsBackToCodeWhenLocationMissing() throws Exception {
        when(defaultLocationResolver.getDefaultLocationCode()).thenReturn("MAGASIN");
        when(stockLocationAdminService.findByCode("MAGASIN")).thenReturn(null);

        mockMvc.perform(get("/api/agent/stock/locations/default"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("MAGASIN"))
                .andExpect(jsonPath("$.label").value("MAGASIN"));
    }

    @Test
    void getTree_returnsLocationTree() throws Exception {
        LocationTreeResponse store = LocationTreeResponse.builder()
                .code("STORE-DEFAULT")
                .label("Magasin Principal")
                .type("STORE")
                .active(true)
                .displayOrder(1)
                .children(List.of(LocationTreeResponse.builder()
                        .code("RAYON-BOISSONS")
                        .label("Rayon Boissons")
                        .type("AISLE")
                        .active(true)
                        .displayOrder(1)
                        .children(List.of())
                        .build()))
                .build();

        LocationTreeResponse home = LocationTreeResponse.builder()
                .code("HOME")
                .label("Domicile")
                .type("HOME")
                .active(true)
                .displayOrder(2)
                .children(List.of())
                .build();

        when(locationTreeService.getTree(null)).thenReturn(List.of(store, home));

        mockMvc.perform(get("/api/agent/stock/locations/tree"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("STORE-DEFAULT"))
                .andExpect(jsonPath("$[0].label").value("Magasin Principal"))
                .andExpect(jsonPath("$[0].children[0].code").value("RAYON-BOISSONS"))
                .andExpect(jsonPath("$[1].code").value("HOME"))
                .andExpect(jsonPath("$[1].type").value("HOME"));
    }

    @Test
    void getTree_empty_returnsEmptyArray() throws Exception {
        when(locationTreeService.getTree(null)).thenReturn(List.of());

        mockMvc.perform(get("/api/agent/stock/locations/tree"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @WithMockUser(roles = "AGENT")
    void listLocationProductsDoesNotExposePurchaseReferencesToAgent() throws Exception {
        StockLocationProductQuantityResponse product = StockLocationProductQuantityResponse.builder()
                .productId("product-1")
                .purchaseReferences(List.of(CommercialUnitPriceResponse.builder()
                        .unit("piece").amount(new BigDecimal("100.000")).build()))
                .saleReferences(List.of())
                .build();
        when(stockLocationAdminService.listLocationProductQuantities(
                eq("MAIN"), eq(0), eq(20), isNull(), isNull(), isNull(), isNull(), isNull()))
                .thenReturn(new PageImpl<>(List.of(product), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/agent/stock/locations/MAIN/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].productId").value("product-1"))
                .andExpect(jsonPath("$.content[0].purchaseReferences").isEmpty());
    }
}
