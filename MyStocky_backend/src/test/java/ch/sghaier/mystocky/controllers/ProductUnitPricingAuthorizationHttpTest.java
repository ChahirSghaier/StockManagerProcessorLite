package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.config.SecurityConfig;
import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.produit.ProduitResponse;
import ch.sghaier.mystocky.fiscal.FiscalLocalizationRegistry;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsUseCase;
import ch.sghaier.mystocky.product.application.GetProductUpdateSnapshotUseCase;
import ch.sghaier.mystocky.product.application.UpdateProductUseCase;
import ch.sghaier.mystocky.pricing.application.MoneyV2ProductPricingUseCase;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IProduitService;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.SetupStateService;
import ch.sghaier.mystocky.services.rule.ProductContextResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ProduitController.class)
@Import(SecurityConfig.class)
@AutoConfigureMockMvc
class ProductUnitPricingAuthorizationHttpTest {
    @Autowired private MockMvc mockMvc;

    @MockBean private IProduitService produitService;
    @MockBean private CurrentUserProvider currentUserProvider;
    @MockBean private JwtTokenProvider jwtTokenProvider;
    @MockBean private IntentLogService intentLogService;
    @MockBean private ProductContextResolver productContextResolver;
    @MockBean private FiscalLocalizationRegistry fiscalLocalizationRegistry;
    @MockBean private UpdateProductUseCase updateProductUseCase;
    @MockBean private ConfigureProductUnitsUseCase configureProductUnitsUseCase;
    @MockBean private GetProductUpdateSnapshotUseCase getProductUpdateSnapshotUseCase;
    @MockBean private ProductPricingResponseProjector productPricingResponseProjector;
    @MockBean private MoneyV2ProductPricingUseCase moneyV2ProductPricingUseCase;
    @MockBean private SetupStateService setupStateService;

    @BeforeEach
    void setupIsComplete() {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        when(produitService.getUnitHierarchy("p-1")).thenReturn(currentHierarchy());
        when(productPricingResponseProjector.forCurrentActor(any(ProductUnitHierarchyResponse.class), any()))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    @WithMockUser(roles = "AGENT")
    void agentCannotChangeOrClearUnitPrices() throws Exception {
        mockMvc.perform(put("/api/produits/p-1/unit-hierarchy")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"baseUnit":"piece","rules":[],"salePrices":{"carton":26},"purchasePrices":{}}
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/produits/p-1/unit-hierarchy")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"baseUnit":"piece","rules":[],"salePrices":{},"purchasePrices":{}}
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/produits/p-1/unit-hierarchy")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"baseUnit":"piece","rules":[],"salePrices":{},"purchasePrices":{},"qualifyLegacyPrices":true}
                                """))
                .andExpect(status().isForbidden());

        verify(configureProductUnitsUseCase, never()).execute(any());
    }

    @Test
    @WithMockUser(roles = "AGENT")
    void agentMaySaveUnchangedPricesAlongWithAnAllowedHierarchyChange() throws Exception {
        when(produitService.getUnitHierarchy("p-1")).thenReturn(currentHierarchy(), currentHierarchy());
        when(produitService.getUnitHierarchy("p-1")).thenReturn(currentHierarchy(), currentHierarchy());

        mockMvc.perform(put("/api/produits/p-1/unit-hierarchy")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"baseUnit":"piece","rules":[],"salePrices":{"carton":25},"purchasePrices":{}}
                                """))
                .andExpect(status().isOk());

        verify(configureProductUnitsUseCase).execute(any());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void adminMayChangeUnitPrices() throws Exception {
        when(produitService.getUnitHierarchy("p-1")).thenReturn(currentHierarchy(), currentHierarchy());

        mockMvc.perform(put("/api/produits/p-1/unit-hierarchy")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"baseUnit":"piece","rules":[],"salePrices":{"carton":26},"purchasePrices":{}}
                                """))
                .andExpect(status().isOk());

        verify(configureProductUnitsUseCase).execute(any());
    }

    @Test
    void anonymousUnitPriceMutationIsUnauthorized() throws Exception {
        mockMvc.perform(put("/api/produits/p-1/unit-hierarchy")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"baseUnit":"piece","rules":[],"salePrices":{"carton":26},"purchasePrices":{}}
                                """))
                .andExpect(status().isUnauthorized());
    }

    private ProductUnitHierarchyResponse currentHierarchy() {
        return ProductUnitHierarchyResponse.builder()
                .baseUnit("piece")
                .rules(java.util.List.of())
                .salePrices(Map.of("carton", new BigDecimal("25.000")))
                .purchasePrices(Map.of())
                .unitPricingSchemaVersion(2)
                .currencyCode("TND")
                .build();
    }
}
