package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.pos.PosCashSessionResponse;
import ch.sghaier.mystocky.dto.pos.PosCashConfigurationResponse;
import ch.sghaier.mystocky.domain.entity.PosCashRegisterJpa;


import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PosCashSessionPolicyServiceTest {
    @Mock
    private PosCashConfigurationService configService;

    @Mock
    private PosCashRegisterService registerService;

    @InjectMocks
    private PosCashSessionPolicyService policyService;

    private PosCashRegisterJpa testRegister;

    @BeforeEach
    void setUp() {
        testRegister = new PosCashRegisterJpa();
        testRegister.setId("REG-001");
        testRegister.setCode("CASSA_01");
    }

    @Test
    void testIsAutoApprovalEnabled_WhenTrue() {
        var config = new PosCashConfigurationResponse();
        config.setAutoApproveCashSession(true);
        when(configService.getCurrent()).thenReturn(config);

        assertTrue(policyService.isAutoApprovalEnabled());
    }

    @Test
    void testIsAutoApprovalEnabled_WhenFalse() {
        var config = new PosCashConfigurationResponse();
        config.setAutoApproveCashSession(false);
        when(configService.getCurrent()).thenReturn(config);

        assertFalse(policyService.isAutoApprovalEnabled());
    }

    @Test
    void testRequiresAdminApproval_GlobalConfigTrue() {
        var config = new PosCashConfigurationResponse();
        config.setRequireAdminApprovalToOpenSession(true);
        when(configService.getCurrent()).thenReturn(config);

        assertTrue(policyService.requiresAdminApproval(testRegister));
    }

    @Test
    void testGetOpeningAmount_UsesGlobalDefault() {
        var config = new PosCashConfigurationResponse();
        config.setDefaultOpeningAmount(new BigDecimal("500.00"));
        when(configService.getCurrent()).thenReturn(config);

        BigDecimal amount = policyService.getOpeningAmount(testRegister);
        assertEquals(new BigDecimal("500.00"), amount);
    }
}
