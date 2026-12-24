package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.UiConfigJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaUiConfigRepository;
import ch.sghaier.mystocky.dto.config.AgentModulesConfigDTO;
import ch.sghaier.mystocky.dto.config.UiConfigRequest;
import ch.sghaier.mystocky.dto.config.UiConfigResponse;
import ch.sghaier.mystocky.services.stock.LocationCodePolicy;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UiConfigServiceTest {

    @Mock
    private JpaUiConfigRepository uiConfigRepository;

    @InjectMocks
    private UiConfigService uiConfigService;

    @Test
    void getPublicConfigShouldCreateDefaultWhenMissing() {
        when(uiConfigRepository.findById(UiConfigJpa.DEFAULT_ID)).thenReturn(Optional.empty());
        when(uiConfigRepository.save(any(UiConfigJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UiConfigResponse response = uiConfigService.getPublicConfig();

        assertNotNull(response);
        assertFalse(Boolean.TRUE.equals(response.getDarkModeEnabled()));
        assertNotNull(response.getAgentModules());
        assertTrue(Boolean.TRUE.equals(response.getAgentModules().getStockEntry()));
        assertTrue(Boolean.TRUE.equals(response.getAgentModules().getInvoiceUpload()));
        assertEquals(List.of(LocationCodePolicy.MAGASIN), uiConfigService.getConfiguredStockLocationCodes());
    }

    @Test
    void updateShouldPersistDarkModeAndModuleFlags() {
        UiConfigJpa existing = new UiConfigJpa();
        existing.setId(UiConfigJpa.DEFAULT_ID);
        existing.setDarkModeEnabled(false);
        existing.setAgentModules(UiConfigJpa.AgentModulesConfigJpa.defaults());
        existing.setUpdatedBy("system");

        when(uiConfigRepository.findById(UiConfigJpa.DEFAULT_ID)).thenReturn(Optional.of(existing));
        when(uiConfigRepository.save(any(UiConfigJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UiConfigRequest request = UiConfigRequest.builder()
                .darkModeEnabled(true)
                .agentModules(AgentModulesConfigDTO.builder()
                        .invoiceUpload(false)
                        .paymentApproval(false)
                        .build())
                .build();

        UiConfigResponse response = uiConfigService.update(request, "admin-1");

        assertNotNull(response);
        assertTrue(Boolean.TRUE.equals(response.getDarkModeEnabled()));
        assertFalse(Boolean.TRUE.equals(response.getAgentModules().getInvoiceUpload()));
        assertFalse(Boolean.TRUE.equals(response.getAgentModules().getPaymentApproval()));
        assertTrue(Boolean.TRUE.equals(response.getAgentModules().getStockEntry()));
    }

    @Test
    void createStockLocationShouldKeepStoreMappedToBaseLocation() {
        UiConfigJpa existing = new UiConfigJpa();
        existing.setId(UiConfigJpa.DEFAULT_ID);
        existing.setDarkModeEnabled(false);
        existing.setAgentModules(UiConfigJpa.AgentModulesConfigJpa.defaults());
        existing.setStockLocationCodes(List.of(LocationCodePolicy.MAGASIN));
        existing.setUpdatedBy("system");

        when(uiConfigRepository.findById(UiConfigJpa.DEFAULT_ID)).thenReturn(Optional.of(existing));

        String nextCode = uiConfigService.createStockLocation("STORE", "admin-1");

        assertEquals(LocationCodePolicy.MAGASIN, nextCode);
        assertEquals(List.of(LocationCodePolicy.MAGASIN), existing.getStockLocationCodes());
    }

    @Test
    void archiveStockLocationShouldRemoveConfiguredLocation() {
        UiConfigJpa existing = new UiConfigJpa();
        existing.setId(UiConfigJpa.DEFAULT_ID);
        existing.setDarkModeEnabled(false);
        existing.setAgentModules(UiConfigJpa.AgentModulesConfigJpa.defaults());
        existing.setStockLocationCodes(List.of(LocationCodePolicy.MAGASIN, "RESERVE"));
        existing.setUpdatedBy("system");

        when(uiConfigRepository.findById(UiConfigJpa.DEFAULT_ID)).thenReturn(Optional.of(existing));
        when(uiConfigRepository.save(any(UiConfigJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        uiConfigService.archiveStockLocation("RESERVE", "admin-1");

        assertEquals(List.of(LocationCodePolicy.MAGASIN), existing.getStockLocationCodes());
    }

    @Test
    void archiveStockLocationShouldRejectBaseLocation() {
        assertThrows(IllegalStateException.class, () -> uiConfigService.archiveStockLocation(LocationCodePolicy.MAGASIN, "admin-1"));
    }
}
