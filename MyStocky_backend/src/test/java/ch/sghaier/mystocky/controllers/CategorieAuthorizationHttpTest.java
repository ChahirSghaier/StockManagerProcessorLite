package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.config.SecurityConfig;
import ch.sghaier.mystocky.dto.produit.CategorieResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.CategorieService;
import ch.sghaier.mystocky.services.IProduitService;
import ch.sghaier.mystocky.services.SetupStateService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(CategorieController.class)
@Import(SecurityConfig.class)
@AutoConfigureMockMvc
class CategorieAuthorizationHttpTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;

    @MockBean private CategorieService categorieService;
    @MockBean private IProduitService produitService;
    @MockBean private ProductPricingResponseProjector productPricingResponseProjector;
    @MockBean private CurrentUserProvider currentUserProvider;
    @MockBean private JwtTokenProvider jwtTokenProvider;
    @MockBean private SetupStateService setupStateService;

    @BeforeEach
    void markSetupComplete() {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
    }

    @Test
    void anonymousCannotReadOrCreateCategories() throws Exception {
        mockMvc.perform(get("/api/categories/all"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nom\":\"Test\"}"))
                .andExpect(status().isUnauthorized());

        verify(categorieService, never()).getAll();
        verify(categorieService, never()).ajouterCategorie(any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCanReadCategories() throws Exception {
        when(categorieService.getAll()).thenReturn(List.of());

        mockMvc.perform(get("/api/categories/all"))
                .andExpect(status().isOk());

        verify(categorieService).getAll();
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCannotMutateCategories() throws Exception {
        String createBody = "{\"nom\":\"Test\"}";
        String assignProductsBody = "{\"produitIds\":[\"product-1\"]}";

        mockMvc.perform(post("/api/categories").contentType(MediaType.APPLICATION_JSON).content(createBody))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/categories/category-1").contentType(MediaType.APPLICATION_JSON).content(createBody))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/categories/category-1"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/categories/category-1/produits")
                        .contentType(MediaType.APPLICATION_JSON).content(assignProductsBody))
                .andExpect(status().isForbidden());

        verify(categorieService, never()).ajouterCategorie(any());
        verify(categorieService, never()).updateCategorie(any(), any());
        verify(categorieService, never()).deleteCategorie(any());
        verify(categorieService, never()).affecterProduitsACategorie(any(), any(), any());
    }

    @Test
    @WithMockUser(username = "admin-a", roles = "ADMIN")
    void adminCanCreateCategories() throws Exception {
        when(categorieService.ajouterCategorie(any()))
                .thenReturn(CategorieResponse.builder().id("category-1").nom("Test").build());

        mockMvc.perform(post("/api/categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                ch.sghaier.mystocky.dto.produit.CreateCategorieRequest.builder().nom("Test").build())))
                .andExpect(status().isOk());

        verify(categorieService).ajouterCategorie(any());
    }
}
