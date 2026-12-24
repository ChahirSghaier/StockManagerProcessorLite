package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.setup.BootstrapState;
import ch.sghaier.mystocky.entities.config.SetupStep;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.SetupBootstrapService;
import ch.sghaier.mystocky.services.SetupStateService;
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

@WebMvcTest(controllers = SetupController.class)
@AutoConfigureMockMvc(addFilters = false)
class SetupControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private SetupBootstrapService setupBootstrapService;

    @MockBean
    private SetupStateService setupStateService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void statusShouldReturnAllContractFields() throws Exception {
        when(setupStateService.getBootstrapState()).thenReturn(BootstrapState.READY);
        when(setupStateService.isSetupCompleted()).thenReturn(false);
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);

        mockMvc.perform(get("/api/setup/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("READY"))
                .andExpect(jsonPath("$.setupRequired").isBoolean())
                .andExpect(jsonPath("$.adminExists").isBoolean())
                .andExpect(jsonPath("$.completed").isBoolean())
                .andExpect(jsonPath("$.step").value("PENDING"));
    }

    @Test
    void statusShouldReturnInitializingBeforeInit() throws Exception {
        when(setupStateService.getBootstrapState()).thenReturn(BootstrapState.INITIALIZING);
        when(setupStateService.isSetupCompleted()).thenReturn(false);
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);

        mockMvc.perform(get("/api/setup/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("INITIALIZING"));
    }

    @Test
    void statusShouldReturnReadyAfterInit() throws Exception {
        when(setupStateService.getBootstrapState()).thenReturn(BootstrapState.READY);
        when(setupStateService.isSetupCompleted()).thenReturn(false);
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);

        mockMvc.perform(get("/api/setup/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("READY"));
    }

    @Test
    void statusShouldReturnCompletedAfterSetupDone() throws Exception {
        when(setupStateService.getBootstrapState()).thenReturn(BootstrapState.READY);
        when(setupStateService.isSetupCompleted()).thenReturn(true);
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.DONE);

        mockMvc.perform(get("/api/setup/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("READY"))
                .andExpect(jsonPath("$.completed").value(true))
                .andExpect(jsonPath("$.step").value("DONE"));
    }

    @Test
    void stateMustBeValidBootstrapStateValue() throws Exception {
        when(setupStateService.getBootstrapState()).thenReturn(BootstrapState.READY);
        when(setupStateService.isSetupCompleted()).thenReturn(false);
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.PENDING);

        String body = mockMvc.perform(get("/api/setup/status"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        assert body.contains("\"state\":\"READY\"") || body.contains("\"state\":\"INITIALIZING\"")
                : "state must be READY or INITIALIZING, got: " + body;
    }

    @Test
    void statusShouldReturnFiscalConfigurationFieldsWhenCompanyConfigured() throws Exception {
        when(setupStateService.getBootstrapState()).thenReturn(BootstrapState.READY);
        when(setupStateService.isSetupCompleted()).thenReturn(false);
        when(setupStateService.getCurrentStep()).thenReturn(SetupStep.COMPANY);

        ch.sghaier.mystocky.dto.setup.CompanySetupResponse company = ch.sghaier.mystocky.dto.setup.CompanySetupResponse.builder()
                .companyName("Ma Boutique")
                .country("TN")
                .fiscalCountry("TN")
                .currency("TND")
                .currencyDecimals(3)
                .vatRate(new java.math.BigDecimal("0.190"))
                .configurationSource("FISCAL_LOCALIZATION")
                .build();
        when(setupBootstrapService.getCompany()).thenReturn(company);

        mockMvc.perform(get("/api/setup/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.country").value("TN"))
                .andExpect(jsonPath("$.fiscalCountry").value("TN"))
                .andExpect(jsonPath("$.currency").value("TND"))
                .andExpect(jsonPath("$.currencyDecimals").value(3))
                .andExpect(jsonPath("$.defaultTaxRate").value(0.190))
                .andExpect(jsonPath("$.fiscalLocalization").value("TN"))
                .andExpect(jsonPath("$.configurationSource").value("FISCAL_LOCALIZATION"));
    }

    @Test
    void getCompanyShouldReturnFiscalCountryAndSource() throws Exception {
        ch.sghaier.mystocky.dto.setup.CompanySetupResponse company = ch.sghaier.mystocky.dto.setup.CompanySetupResponse.builder()
                .companyName("Ma Boutique")
                .country("TN")
                .fiscalCountry("TN")
                .currency("TND")
                .currencyDecimals(3)
                .vatRate(new java.math.BigDecimal("0.190"))
                .configurationSource("FISCAL_LOCALIZATION")
                .build();
        when(setupBootstrapService.getCompany()).thenReturn(company);

        mockMvc.perform(get("/api/setup/company"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName").value("Ma Boutique"))
                .andExpect(jsonPath("$.fiscalCountry").value("TN"))
                .andExpect(jsonPath("$.currency").value("TND"))
                .andExpect(jsonPath("$.currencyDecimals").value(3))
                .andExpect(jsonPath("$.vatRate").value(0.190))
                .andExpect(jsonPath("$.configurationSource").value("FISCAL_LOCALIZATION"));
    }
}
