package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.domain.spec.ProduitFilter;
import ch.sghaier.mystocky.product.api.ProductUpdateSnapshot;
import ch.sghaier.mystocky.product.application.GetProductUpdateSnapshotUseCase;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.dto.produit.ProduitListResponse;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;

import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IProduitService;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.rule.ProductContextResolver;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsCommand;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsUseCase;
import ch.sghaier.mystocky.product.application.UpdateProductCommand;
import ch.sghaier.mystocky.product.application.UpdateProductUseCase;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.pricing.application.ProductUnitPricingUseCase;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.test.context.support.WithMockUser;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ProduitController.class)
@Import(ProductPricingResponseProjector.class)
@AutoConfigureMockMvc(addFilters = false)
@WithMockUser(roles = "ADMIN")
class ProduitControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private IProduitService produitService;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @MockBean
    private JwtTokenProvider jwtTokenProvider;
    @MockBean
    private IntentLogService intentLogService;
    @MockBean
    private ProductContextResolver productContextResolver;
    @MockBean
    private FiscalLocalizationRegistry fiscalLocalizationRegistry;
    @MockBean
    private UpdateProductUseCase updateProductUseCase;
    @MockBean
    private ConfigureProductUnitsUseCase configureProductUnitsUseCase;
    @MockBean
    private GetProductUpdateSnapshotUseCase getProductUpdateSnapshotUseCase;
    @MockBean
    private MoneyV2ProductPricingUseCase moneyV2ProductPricingUseCase;
    @MockBean
    private ProductUnitPricingUseCase productUnitPricingUseCase;

    @BeforeEach
    void allowLegacyPricingForControllerTests() {
        when(getProductUpdateSnapshotUseCase.execute(any(ProductId.class)))
                .thenReturn(Optional.of(new ProductUpdateSnapshot(null, null, null, null,
                        null, null, null, null, 1)));
    }

    @Test
    void createProduitShouldReturn201AndUseCurrentUser() throws Exception {
        CreateProduitRequest request = buildCreateRequest("SKU-HTTP-1", "Produit HTTP");

        ProduitResponse response = ProduitResponse.builder()
                .id("prod-1")
                .sku("SKU-HTTP-1")
                .nom("Produit HTTP")
                .statut("EN_STOCK")
                .actif(true)
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(produitService.createProduit(any(CreateProduitRequest.class), eq("user-http"))).thenReturn(response);

        mockMvc.perform(post("/api/produits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("prod-1"))
                .andExpect(jsonPath("$.sku").value("SKU-HTTP-1"));

        verify(produitService).createProduit(any(CreateProduitRequest.class), eq("user-http"));
    }

    @Test
    void createProduitShouldReturn400WhenBodyInvalid() throws Exception {
        CreateProduitRequest request = buildCreateRequest("", "Produit HTTP");

        mockMvc.perform(post("/api/produits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        verify(produitService, never()).createProduit(any(CreateProduitRequest.class), any(String.class));
    }

    @Test
    void getProduitShouldReturn200() throws Exception {
        when(produitService.getProduit("prod-1")).thenReturn(buildProduitResponse("prod-1", "SKU-1", "P1"));

        mockMvc.perform(get("/api/produits/prod-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("prod-1"));
    }

    @Test
    void getProduitShouldReturn404WhenMissing() throws Exception {
        when(produitService.getProduit("missing")).thenThrow(new NotFoundException("Produit introuvable"));

        mockMvc.perform(get("/api/produits/missing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.message").value("Produit introuvable"));
    }

    @Test
    void getProduitBySkuShouldReturn200() throws Exception {
        when(produitService.getProduitBySku("SKU-1")).thenReturn(buildProduitResponse("prod-1", "SKU-1", "P1"));

        mockMvc.perform(get("/api/produits/sku/SKU-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sku").value("SKU-1"));
    }

    @Test
    void listProduitsShouldReturnPagedResponse() throws Exception {
        PagedResponse<ProduitResponse> paged = PagedResponse.<ProduitResponse>builder()
                .content(List.of(buildProduitResponse("prod-1", "SKU-1", "P1")))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();
        when(produitService.listProduits(eq(0), eq(10), eq("dateCreation"), eq("DESC"), any())).thenReturn(paged);

        mockMvc.perform(get("/api/produits"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("prod-1"))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void listProduitsWithCategoryFilterShouldCallServiceWithFilter() throws Exception {
        PagedResponse<ProduitResponse> paged = PagedResponse.<ProduitResponse>builder()
                .content(List.of(buildProduitResponse("prod-cat", "SKU-CAT", "Categorie Filter")))
                .page(0).pageSize(10).totalElements(1L).totalPages(1)
                .hasNext(false).hasPrevious(false).build();
        when(produitService.listProduits(eq(0), eq(10), eq("dateCreation"), eq("DESC"), any(ProduitFilter.class)))
                .thenReturn(paged);

        mockMvc.perform(get("/api/produits?categoryId=cat-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("prod-cat"));
    }

    @Test
    void listProduitsWithStatutFilterShouldCallServiceWithFilter() throws Exception {
        PagedResponse<ProduitResponse> paged = PagedResponse.<ProduitResponse>builder()
                .content(List.of(buildProduitResponse("prod-stat", "SKU-STAT", "Statut Filter")))
                .page(0).pageSize(10).totalElements(1L).totalPages(1)
                .hasNext(false).hasPrevious(false).build();
        when(produitService.listProduits(eq(0), eq(10), eq("dateCreation"), eq("DESC"), any(ProduitFilter.class)))
                .thenReturn(paged);

        mockMvc.perform(get("/api/produits?statut=RUPTURE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("prod-stat"));
    }

    @Test
    void listProduitsWithSearchFilterShouldCallServiceWithFilter() throws Exception {
        PagedResponse<ProduitResponse> paged = PagedResponse.<ProduitResponse>builder()
                .content(List.of(buildProduitResponse("prod-sch", "SKU-SCH", "Search Filter")))
                .page(0).pageSize(10).totalElements(1L).totalPages(1)
                .hasNext(false).hasPrevious(false).build();
        when(produitService.listProduits(eq(0), eq(10), eq("dateCreation"), eq("DESC"), any(ProduitFilter.class)))
                .thenReturn(paged);

        mockMvc.perform(get("/api/produits?search=milk"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("prod-sch"));
    }

    @Test
    void listProduitsWithCategoryAndStatutFilterShouldCallServiceWithFilter() throws Exception {
        PagedResponse<ProduitResponse> paged = PagedResponse.<ProduitResponse>builder()
                .content(List.of(buildProduitResponse("prod-both", "SKU-BOTH", "Both Filters")))
                .page(0).pageSize(10).totalElements(1L).totalPages(1)
                .hasNext(false).hasPrevious(false).build();
        when(produitService.listProduits(eq(0), eq(10), eq("dateCreation"), eq("DESC"), any(ProduitFilter.class)))
                .thenReturn(paged);

        mockMvc.perform(get("/api/produits?categoryId=cat-1&statut=EN_STOCK"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("prod-both"));
    }

    @Test
    void listProduitsWithoutFiltersShouldNotUseFilter() throws Exception {
        PagedResponse<ProduitResponse> paged = PagedResponse.<ProduitResponse>builder()
                .content(List.of(buildProduitResponse("prod-nof", "SKU-NOF", "No Filter")))
                .page(0).pageSize(10).totalElements(1L).totalPages(1)
                .hasNext(false).hasPrevious(false).build();
        when(produitService.listProduits(eq(0), eq(10), eq("dateCreation"), eq("DESC"), any())).thenReturn(paged);

        mockMvc.perform(get("/api/produits"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("prod-nof"));
    }

    @Test
    void searchProduitsShouldReturnPagedResponse() throws Exception {
        PagedResponse<ProduitListResponse> paged = PagedResponse.<ProduitListResponse>builder()
                .content(List.of(ProduitListResponse.builder().id("prod-2").sku("SKU-2").nom("P2").build()))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();
        when(produitService.searchProduits("milk", 0, 10)).thenReturn(paged);

        mockMvc.perform(get("/api/produits/search?q=milk"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].sku").value("SKU-2"));
    }

    @Test
    void updateProduitShouldUseCurrentUser() throws Exception {
        CreateProduitRequest request = buildCreateRequest("SKU-HTTP-U", "Produit HTTP U");
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(updateProductUseCase.execute(any(UpdateProductCommand.class))).thenReturn(null);
        when(produitService.getProduit("prod-u"))
                .thenReturn(buildProduitResponse("prod-u", "SKU-HTTP-U", "Produit HTTP U"));

        mockMvc.perform(put("/api/produits/prod-u")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("prod-u"));

        var command = org.mockito.ArgumentCaptor.forClass(UpdateProductCommand.class);
        verify(updateProductUseCase).execute(command.capture());
        assertEquals("prod-u", command.getValue().productId().value());
        assertEquals("user-http", command.getValue().userId());
    }

    @Test
    @WithMockUser(roles = "AGENT")
    void agentCanUpdateDescriptionWithoutChangingProductIdentityOrPricing() throws Exception {
        when(getProductUpdateSnapshotUseCase.execute(new ProductId("prod-agent")))
                .thenReturn(Optional.of(new ProductUpdateSnapshot(
                        "SKU-AGENT", "Produit", "cat-1", "BAR-1",
                        new BigDecimal("10.00"), new BigDecimal("15.00"), "TND",
                        new BigDecimal("0.19"), 1)));
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-1");
        when(updateProductUseCase.execute(any(UpdateProductCommand.class))).thenReturn(null);
        when(produitService.getProduit("prod-agent"))
                .thenReturn(buildProduitResponse("prod-agent", "SKU-AGENT", "Produit"));
        CreateProduitRequest request = CreateProduitRequest.builder()
                .sku("SKU-AGENT").nom("Produit").description("Description mise à jour")
                .categorieId("cat-1").codeBarres("BAR-1")
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(new BigDecimal("10.00"))
                        .prixVente(new BigDecimal("15.00"))
                        .devise("TND")
                        .build())
                .build();

        mockMvc.perform(put("/api/produits/prod-agent")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        ArgumentCaptor<UpdateProductCommand> command = ArgumentCaptor.forClass(UpdateProductCommand.class);
        verify(updateProductUseCase).execute(command.capture());
        assertEquals("Description mise à jour", command.getValue().identity().description());
        assertNull(command.getValue().pricingChange());
    }

    @Test
    @WithMockUser(roles = "AGENT")
    void agentCannotChangeProductPriceThroughGeneralUpdateEndpoint() throws Exception {
        when(getProductUpdateSnapshotUseCase.execute(new ProductId("prod-agent")))
                .thenReturn(Optional.of(new ProductUpdateSnapshot(
                        "SKU-AGENT", "Produit", "cat-1", "BAR-1",
                        new BigDecimal("10.00"), new BigDecimal("15.00"), "TND",
                        new BigDecimal("0.19"), 1)));
        CreateProduitRequest request = CreateProduitRequest.builder()
                .sku("SKU-AGENT").nom("Produit").categorieId("cat-1").codeBarres("BAR-1")
                .pricingInfo(PricingInfoRequest.builder().prixVente(new BigDecimal("18.00")).build())
                .build();

        mockMvc.perform(put("/api/produits/prod-agent")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());

        verify(updateProductUseCase, never()).execute(any(UpdateProductCommand.class));
    }

    @Test
    void updateProduitShouldReturn409OnDuplicateSku() throws Exception {
        CreateProduitRequest request = buildCreateRequest("SKU-DUP", "Produit Dup");
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(updateProductUseCase.execute(any(UpdateProductCommand.class)))
                .thenThrow(new ConflictException("SKU deja existant", "PRODUCT_SKU_ALREADY_EXISTS", "sku"));

        mockMvc.perform(put("/api/produits/prod-u")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.message").value("SKU deja existant"))
                .andExpect(jsonPath("$.code").value("PRODUCT_SKU_ALREADY_EXISTS"))
                .andExpect(jsonPath("$.field").value("sku"));
    }

    @Test
    void legacyPricingEndpointRejectsMoneyV2Product() throws Exception {
        when(getProductUpdateSnapshotUseCase.execute(new ProductId("money-v2")))
                .thenReturn(Optional.of(new ProductUpdateSnapshot(null, null, null, null,
                        null, null, null, null, 2)));
        PricingInfoRequest request = PricingInfoRequest.builder()
                .prixAchat(new BigDecimal("4.000"))
                .prixVente(new BigDecimal("10.000"))
                .devise("TND")
                .build();

        mockMvc.perform(patch("/api/produits/money-v2/pricing")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict());

        verify(updateProductUseCase, never()).execute(any(UpdateProductCommand.class));
    }

    @Test
    void createProduitShouldReturn409OnDuplicateSku() throws Exception {
        CreateProduitRequest request = buildCreateRequest("SKU-DUP", "Produit Dup");
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(produitService.createProduit(any(CreateProduitRequest.class), eq("user-http")))
                .thenThrow(new ConflictException("SKU deja existant : SKU-DUP", "PRODUCT_SKU_ALREADY_EXISTS", "sku"));

        mockMvc.perform(post("/api/produits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.message").value("SKU deja existant : SKU-DUP"))
                .andExpect(jsonPath("$.code").value("PRODUCT_SKU_ALREADY_EXISTS"))
                .andExpect(jsonPath("$.field").value("sku"));
    }

    @Test
    void adjustStockShouldUseCurrentUser() throws Exception {
        AdjustStockRequest request = AdjustStockRequest.builder()
                .unite("l")
                .quantiteDelta(new BigDecimal("5"))
                .quantiteMin(new BigDecimal("10"))
                .quantiteMax(new BigDecimal("100"))
                .localisation("WAREHOUSE_A")
                .build();

        ProduitResponse response = ProduitResponse.builder()
                .id("prod-2")
                .sku("SKU-HTTP-2")
                .nom("Produit HTTP 2")
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(produitService.adjustStock(eq("prod-2"), any(AdjustStockRequest.class), eq("user-http"), anyString())).thenReturn(response);

        mockMvc.perform(patch("/api/produits/prod-2/stock")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("prod-2"));

        verify(produitService).adjustStock(eq("prod-2"), any(AdjustStockRequest.class), eq("user-http"), anyString());
    }

    @Test
    void modifyPricingShouldUseCurrentUser() throws Exception {
        PricingInfoRequest request = PricingInfoRequest.builder()
                .prixAchat(new BigDecimal("10"))
                .prixVente(new BigDecimal("15"))
                .devise("TND")
                .tvaInclusePrixAchat(false)
                .build();
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(updateProductUseCase.execute(any(UpdateProductCommand.class))).thenReturn(null);
        when(produitService.getProduit("prod-3"))
                .thenReturn(buildProduitResponse("prod-3", "SKU-3", "P3"));

        mockMvc.perform(patch("/api/produits/prod-3/pricing")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("prod-3"));

        var command = org.mockito.ArgumentCaptor.forClass(UpdateProductCommand.class);
        verify(updateProductUseCase).execute(command.capture());
        assertEquals("prod-3", command.getValue().productId().value());
        assertEquals("user-http", command.getValue().userId());
    }


    @Test
    void modifyPricingShouldAcceptPartialPayload() throws Exception {
        PricingInfoRequest request = PricingInfoRequest.builder()
                .prixVente(new BigDecimal("17"))
                .build();
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(updateProductUseCase.execute(any(UpdateProductCommand.class))).thenReturn(null);
        when(produitService.getProduit("prod-3"))
                .thenReturn(buildProduitResponse("prod-3", "SKU-3", "P3"));

        mockMvc.perform(patch("/api/produits/prod-3/pricing")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("prod-3"));

        verify(updateProductUseCase).execute(any(UpdateProductCommand.class));
    }

    @Test
    void modifyPricingShouldCharacterizeOmittedAndExplicitNullAsSameCommandValues() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(updateProductUseCase.execute(any(UpdateProductCommand.class))).thenReturn(null);
        when(produitService.getProduit("prod-3"))
                .thenReturn(buildProduitResponse("prod-3", "SKU-3", "P3"));

        mockMvc.perform(patch("/api/produits/prod-3/pricing")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/produits/prod-3/pricing")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prixAchat\":null,\"prixVente\":null}"))
                .andExpect(status().isOk());

        ArgumentCaptor<UpdateProductCommand> commands = ArgumentCaptor.forClass(UpdateProductCommand.class);
        verify(updateProductUseCase, times(2)).execute(commands.capture());
        var first = commands.getAllValues().get(0).pricingChange();
        var second = commands.getAllValues().get(1).pricingChange();
        assertEquals(first, second);
        assertNull(first.purchasePrice());
        assertNull(first.salePrice());
    }

    @Test
    void deleteProduitShouldUseCurrentUser() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");

        mockMvc.perform(delete("/api/produits/prod-del"))
                .andExpect(status().isNoContent());

        verify(produitService).deleteProduit("prod-del", "user-http");
    }

    @Test
    void getMovementsByProduitShouldReturnPage() throws Exception {
        StockMovementCommand movement = StockMovementCommand.builder()
                .id("m-1")
                .produitId("prod-1")
                .unite("l")
                .quantite(new BigDecimal("5"))
                .type(MovementType.IN)
                .timestamp(LocalDateTime.now())
                .build();
        when(produitService.getMovementsByProduit(eq("prod-1"), any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(movement), PageRequest.of(0, 10), 1));

        mockMvc.perform(get("/api/produits/prod-1/stock-movements?page=0&size=10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("m-1"))
                .andExpect(jsonPath("$.content[0].type").value("IN"));
    }

    @Test
    void recentStockMovementsShouldBeAvailableWithDefaults() throws Exception {
        when(produitService.getRecentStockMovements(any(org.springframework.data.domain.Pageable.class), any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of()));

        mockMvc.perform(get("/api/produits/stock-movements/recent"))
                .andExpect(status().isOk());
    }


    @Test
    void adjustStockShouldReturn400WhenThresholdRangeInvalid() throws Exception {
        AdjustStockRequest request = AdjustStockRequest.builder()
                .unite("piece")
                .quantiteDelta(new BigDecimal("5"))
                .quantiteMin(new BigDecimal("20"))
                .quantiteMax(new BigDecimal("10"))
                .localisation("WAREHOUSE_A")
                .build();

        mockMvc.perform(patch("/api/produits/prod-2/stock")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        verify(produitService, never()).adjustStock(any(String.class), any(AdjustStockRequest.class), any(String.class), any(String.class));
    }

    @Test
    void doubleAdjustStockShouldUseDistinctCorrelationIds() throws Exception {
        AdjustStockRequest request = AdjustStockRequest.builder()
                .unite("piece")
                .quantiteDelta(new BigDecimal("5"))
                .localisation("WAREHOUSE_A")
                .build();
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-http");
        when(produitService.adjustStock(eq("prod-2"), any(AdjustStockRequest.class), eq("user-http"), anyString()))
                .thenReturn(buildProduitResponse("prod-2", "SKU-HTTP-2", "Produit HTTP 2"));

        mockMvc.perform(patch("/api/produits/prod-2/stock")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/produits/prod-2/stock")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        ArgumentCaptor<String> serviceCaptor = ArgumentCaptor.forClass(String.class);
        verify(produitService, times(2)).adjustStock(
                eq("prod-2"), any(AdjustStockRequest.class), eq("user-http"), serviceCaptor.capture());
        ArgumentCaptor<String> intentCaptor = ArgumentCaptor.forClass(String.class);
        verify(intentLogService, times(2)).recordIntent(
                eq("MANUAL_ADJUSTMENT"), intentCaptor.capture(), eq("BACKEND_CONTROLLER"),
                eq("user-http"), eq(""), anyString(), anyString(), eq(true), anyLong());

        List<String> serviceIds = serviceCaptor.getAllValues();
        List<String> intentIds = intentCaptor.getAllValues();
        assertEquals(serviceIds, intentIds);
        assertEquals(2, serviceIds.stream().distinct().count());
        assertTrue(serviceIds.stream().allMatch(id -> id.length() == 36));
    }

    @Test
    void createProduitShouldReturn400WhenStockThresholdRangeInvalid() throws Exception {
        CreateProduitRequest request = buildCreateRequest("SKU-HTTP-INVALID-STOCK", "Produit invalide stock");
        request.setStock(Map.of(
                "piece",
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("10"))
                        .quantiteMin(new BigDecimal("50"))
                        .quantiteMax(new BigDecimal("20"))
                        .localisation("WAREHOUSE_A")
                        .build()
        ));

        mockMvc.perform(post("/api/produits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        verify(produitService, never()).createProduit(any(CreateProduitRequest.class), any(String.class));
    }
    private CreateProduitRequest buildCreateRequest(String sku, String nom) {
        return CreateProduitRequest.builder()
                .sku(sku)
                .nom(nom)
                .categorieId("cat-1")
                .pricingInfo(PricingInfoRequest.builder()
                        .prixAchat(new BigDecimal("10"))
                        .prixVente(new BigDecimal("15"))
                        .devise("TND")
                        .build())
                .stock(Map.of())
                .build();
    }

    private ProduitResponse buildProduitResponse(String id, String sku, String nom) {
        return ProduitResponse.builder()
                .id(id)
                .sku(sku)
                .nom(nom)
                .statut("EN_STOCK")
                .actif(true)
                .build();
    }
}

