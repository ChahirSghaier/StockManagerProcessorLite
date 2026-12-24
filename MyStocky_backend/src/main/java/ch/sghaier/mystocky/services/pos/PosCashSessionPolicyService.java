package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.pos.PosCashConfigurationResponse;
import ch.sghaier.mystocky.domain.entity.PosCashRegisterJpa;
import ch.sghaier.mystocky.domain.entity.RegisterConfiguration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;

@Service
@RequiredArgsConstructor
public class PosCashSessionPolicyService {
    private final PosCashConfigurationService configService;

    public boolean isAutoApprovalEnabled() {
        PosCashConfigurationResponse config = configService.getCurrent();
        return Boolean.TRUE.equals(config.getAutoApproveCashSession());
    }

    public boolean requiresAdminApproval(PosCashRegisterJpa register) {
        if (register == null || register.getId() == null) {
            throw new IllegalArgumentException("Cash register required for approval check");
        }

        PosCashConfigurationResponse globalConfig = configService.getCurrent();
        if (Boolean.TRUE.equals(globalConfig.getRequireAdminApprovalToOpenSession())) {
            return true;
        }

        Boolean registerOverride = getRegisterApprovalOverride(register);
        if (registerOverride != null) {
            return registerOverride;
        }

        return false;
    }

    public BigDecimal getOpeningAmount(PosCashRegisterJpa register) {
        if (register == null || register.getId() == null) {
            throw new IllegalArgumentException("Cash register required to get opening amount");
        }

        BigDecimal registerAmount = getRegisterDefaultOpeningAmount(register);
        if (registerAmount != null && registerAmount.compareTo(BigDecimal.ZERO) > 0) {
            return registerAmount;
        }

        PosCashConfigurationResponse globalConfig = configService.getCurrent();
        BigDecimal globalAmount = globalConfig.getDefaultOpeningAmount();
        return globalAmount != null ? globalAmount : BigDecimal.ZERO;
    }

    private Boolean getRegisterApprovalOverride(PosCashRegisterJpa register) {
        if (register.getConfiguration() == null) {
            return null;
        }
        return register.getConfiguration().getRequireAdminApprovalToOpenSession();
    }

    private BigDecimal getRegisterDefaultOpeningAmount(PosCashRegisterJpa register) {
        if (register.getConfiguration() == null) {
            return null;
        }
        return register.getConfiguration().getDefaultOpeningCash();
    }
}
