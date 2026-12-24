package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.config.AgentModulesConfigDTO;
import ch.sghaier.mystocky.dto.config.UiConfigRequest;
import ch.sghaier.mystocky.dto.config.UiConfigResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.UiConfigService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = UiConfigController.class)
@AutoConfigureMockMvc(addFilters = false)
class UiConfigControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private UiConfigService uiConfigService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void getPublicConfigShouldReturnCurrentFlags() throws Exception {
        UiConfigResponse response = UiConfigResponse.builder()
                .darkModeEnabled(true)
                .agentModules(AgentModulesConfigDTO.builder()
                        .stockEntry(true)
                        .invoiceUpload(false)
                        .build())
                .updatedBy("admin")
                .build();

        when(uiConfigService.getPublicConfig()).thenReturn(response);

        mockMvc.perform(get("/api/config/ui"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.darkModeEnabled").value(true))
                .andExpect(jsonPath("$.agentModules.invoiceUpload").value(false));
    }

    @Test
    void updateAdminConfigShouldUseCurrentUser() throws Exception {
        UiConfigRequest request = UiConfigRequest.builder()
                .darkModeEnabled(true)
                .agentModules(AgentModulesConfigDTO.builder()
                        .invoiceUpload(false)
                        .build())
                .build();

        UiConfigResponse response = UiConfigResponse.builder()
                .darkModeEnabled(true)
                .agentModules(AgentModulesConfigDTO.builder()
                        .invoiceUpload(false)
                        .build())
                .updatedBy("admin-1")
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("admin-1");
        when(uiConfigService.update(any(UiConfigRequest.class), eq("admin-1"))).thenReturn(response);

        mockMvc.perform(put("/api/admin/config/ui")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.darkModeEnabled").value(true))
                .andExpect(jsonPath("$.updatedBy").value("admin-1"));
    }
}
