package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.produit.DefaultLocationResponse;
import ch.sghaier.mystocky.dto.produit.LocationPolicyResponse;
import ch.sghaier.mystocky.dto.produit.LocationTreeResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationActiveResponse;
import ch.sghaier.mystocky.dto.produit.StockLocationCreateRequest;
import ch.sghaier.mystocky.dto.produit.StockLocationUpdateRequest;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.produit.DefaultLocationResolver;
import ch.sghaier.mystocky.services.produit.LocationTreeService;
import ch.sghaier.mystocky.services.produit.StockLocationAdminService;
import ch.sghaier.mystocky.services.stock.LocationHierarchyPolicy;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AdminStockLocationController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdminStockLocationControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @MockBean
    private StockLocationAdminService stockLocationAdminService;

    @MockBean
    private LocationTreeService locationTreeService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @MockBean
    private DefaultLocationResolver defaultLocationResolver;

    @MockBean
    private LocationHierarchyPolicy hierarchyPolicy;

    @Test
    void getPolicy_returnsCompositionRules() throws Exception {
        LocationPolicyResponse policy = new LocationPolicyResponse(
                List.of("DEPARTMENT", "STORAGE_AREA"),
                List.of(
                        new LocationPolicyResponse.ParentKindRule("ROOT", List.of("STORE"), List.of("DEPARTMENT", "STORAGE_AREA")),
                        new LocationPolicyResponse.ParentKindRule("DEPARTMENT", List.of(), List.of("DEPARTMENT", "STORAGE_AREA")),
                        new LocationPolicyResponse.ParentKindRule("STORAGE_AREA", List.of(), List.of())));
        when(hierarchyPolicy.describePolicy()).thenReturn(policy);

        mockMvc.perform(get("/api/admin/stock/locations/policy"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.creatableKinds[0]").value("DEPARTMENT"))
                .andExpect(jsonPath("$.kindRules[0].parentKind").value("ROOT"))
                .andExpect(jsonPath("$.kindRules[0].parentTypes[0]").value("STORE"))
                .andExpect(jsonPath("$.kindRules[0].childKinds[1]").value("STORAGE_AREA"))
                .andExpect(jsonPath("$.kindRules[2].parentKind").value("STORAGE_AREA"))
                .andExpect(jsonPath("$.kindRules[2].childKinds.length()").value(0));
    }

    @Test
    void createLocation_newFormat_returns201() throws Exception {
        StockLocationCreateRequest req = new StockLocationCreateRequest();
        req.setLabel("Rayon boissons");
        req.setKind("DEPARTMENT");
        req.setParentCode("MAGASIN");

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-1");
        when(stockLocationAdminService.createLocationFromCommand(eq("Rayon boissons"), eq("DEPARTMENT"), eq("MAGASIN"), eq("user-1")))
                .thenReturn(StockLocationActiveResponse.builder()
                        .code("MAGASIN_RAYON_BOISSONS")
                        .label("Rayon boissons")
                        .displayOrder(0)
                        .build());

        mockMvc.perform(post("/api/admin/stock/locations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("MAGASIN_RAYON_BOISSONS"))
                .andExpect(jsonPath("$.label").value("Rayon boissons"));

        verify(stockLocationAdminService).createLocationFromCommand("Rayon boissons", "DEPARTMENT", "MAGASIN", "user-1");
    }

    @Test
    void createLocation_newFormat_storageArea_returns201() throws Exception {
        StockLocationCreateRequest req = new StockLocationCreateRequest();
        req.setLabel("Zone stock arriere");
        req.setKind("STORAGE_AREA");
        req.setParentCode("MAGASIN");

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-1");
        when(stockLocationAdminService.createLocationFromCommand(eq("Zone stock arriere"), eq("STORAGE_AREA"), eq("MAGASIN"), eq("user-1")))
                .thenReturn(StockLocationActiveResponse.builder()
                        .code("MAGASIN_ZONE_STOCK_ARRIERE")
                        .label("Zone stock arriere")
                        .displayOrder(1)
                        .build());

        mockMvc.perform(post("/api/admin/stock/locations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("MAGASIN_ZONE_STOCK_ARRIERE"));
    }

    @Test
    void createLocation_legacyFormat_stillWorksWithWarning() throws Exception {
        StockLocationCreateRequest req = new StockLocationCreateRequest();
        req.setCode("MAGASIN");
        req.setType("STORE");
        req.setWarehouseId("w1");

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-1");
        when(stockLocationAdminService.createLocation(any(), eq("user-1")))
                .thenReturn(StockLocationActiveResponse.builder()
                        .code("MAGASIN")
                        .label("Magasin")
                        .displayOrder(100)
                        .build());

        mockMvc.perform(post("/api/admin/stock/locations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("MAGASIN"));

        verify(stockLocationAdminService).createLocation(any(), eq("user-1"));
    }

    @Test
    void createLocation_invalidKind_returns400() throws Exception {
        StockLocationCreateRequest req = new StockLocationCreateRequest();
        req.setLabel("Test");
        req.setKind("INVALID_KIND");
        req.setParentCode("MAGASIN");

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-1");
        when(stockLocationAdminService.createLocationFromCommand(anyString(), anyString(), anyString(), anyString()))
                .thenThrow(new IllegalArgumentException("No enum constant LocationKind.INVALID_KIND"));

        mockMvc.perform(post("/api/admin/stock/locations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createLocation_emptyRequest_returns400() throws Exception {
        mockMvc.perform(post("/api/admin/stock/locations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updateLocation_returnsUpdatedBody() throws Exception {
        StockLocationUpdateRequest req = new StockLocationUpdateRequest();
        req.setLabel("Magasin principal");
        req.setDescription("Description de test");
        req.setActive(true);

        when(stockLocationAdminService.updateLocationWithResponse(
                eq("MAGASIN"), eq("Magasin principal"), eq("Description de test"), eq(Boolean.TRUE), any(), any()))
                .thenReturn(StockLocationActiveResponse.builder()
                        .code("MAGASIN")
                        .label("Magasin principal")
                        .description("Description de test")
                        .displayOrder(100)
                        .productCount(2)
                        .movementCount(0)
                        .configured(true)
                        .active(true)
                        .childrenCount(0)
                        .build());

        mockMvc.perform(patch("/api/admin/stock/locations/MAGASIN")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("MAGASIN"))
                .andExpect(jsonPath("$.label").value("Magasin principal"))
                .andExpect(jsonPath("$.description").value("Description de test"))
                .andExpect(jsonPath("$.active").value(true));

        verify(stockLocationAdminService).updateLocationWithResponse(
                eq("MAGASIN"), eq("Magasin principal"), eq("Description de test"), eq(Boolean.TRUE), any(), any());
    }

    @Test
    void getTree_returns200() throws Exception {
        when(locationTreeService.getTree(null)).thenReturn(List.of(
                LocationTreeResponse.builder()
                        .code("MAGASIN")
                        .label("Magasin")
                        .type("STORE")
                        .kind("ROOT")
                        .build()
        ));

        mockMvc.perform(get("/api/admin/stock/locations/tree"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("MAGASIN"))
                .andExpect(jsonPath("$[0].kind").value("ROOT"));
    }

    @Test
    void getActiveLocations_returns200() throws Exception {
        when(stockLocationAdminService.listActiveLocations()).thenReturn(List.of(
                StockLocationActiveResponse.builder()
                        .code("MAGASIN")
                        .label("Magasin")
                        .displayOrder(100)
                        .build()
        ));

        mockMvc.perform(get("/api/admin/stock/locations/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("MAGASIN"));
    }
}
