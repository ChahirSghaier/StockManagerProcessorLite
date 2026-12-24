package ch.sghaier.mystocky.schedule;

import ch.sghaier.mystocky.domain.entity.PosCashRegisterJpa;
import ch.sghaier.mystocky.domain.entity.PosCashSessionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPosCashSessionRepository;
import ch.sghaier.mystocky.services.pos.PosCashRegisterService;
import ch.sghaier.mystocky.services.pos.PosCashSessionPolicyService;
import ch.sghaier.mystocky.services.pos.PosCashSessionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@EnableScheduling
@RequiredArgsConstructor
public class PosCashSessionScheduler {
    private final JpaPosCashSessionRepository sessionRepository;
    private final PosCashSessionService sessionService;
    private final PosCashSessionPolicyService policyService;
    private final PosCashRegisterService registerService;

    @Scheduled(fixedDelay = 300000, initialDelay = 60000)
    @Transactional
    public void autoApprovePendingCashSessions() {
        if (!policyService.isAutoApprovalEnabled()) {
            log.debug("Auto-approval of cash sessions is disabled in configuration");
            return;
        }

        List<PosCashSessionJpa> pendingSessions = sessionRepository.findByStatus(
            PosCashSessionService.STATUS_PENDING_APPROVAL
        );

        for (PosCashSessionJpa session : pendingSessions) {
            try {
                autoApproveSingleSession(session);
            } catch (Exception e) {
                log.error("Failed to auto-approve session {}: {}", session.getId(), e.getMessage(), e);
            }
        }

        if (!pendingSessions.isEmpty()) {
            log.info("Auto-approval scheduler processed {} pending cash sessions", pendingSessions.size());
        }
    }

    private void autoApproveSingleSession(PosCashSessionJpa session) {
        PosCashRegisterJpa register = registerService.findByIdOrCode(session.getCashRegisterId());
        if (register == null) {
            log.warn("Cash register {} not found for session {}", session.getCashRegisterId(), session.getId());
            return;
        }

        if (policyService.requiresAdminApproval(register)) {
            log.debug("Session {} on register {} requires manual admin approval", session.getId(), register.getCode());
            return;
        }

        applyAutoApproval(session, register);
    }

    private void applyAutoApproval(PosCashSessionJpa session, PosCashRegisterJpa register) {
        BigDecimal openingAmount = policyService.getOpeningAmount(register);

        session.setStatus(PosCashSessionService.STATUS_OPEN);
        session.setApprovalStatus("APPROVED");
        session.setApprovalUserId("system-auto-approval");
        session.setApprovedAt(LocalDateTime.now());

        if ((session.getOpeningCash() == null || session.getOpeningCash().equals(BigDecimal.ZERO))
            && openingAmount != null && openingAmount.compareTo(BigDecimal.ZERO) > 0) {
            session.setOpeningCash(openingAmount);
        }

        session.setUpdatedAt(LocalDateTime.now());
        sessionRepository.save(session);

        log.info(
            "Auto-approved cash session {} for agent {} on register {}. Opening amount: {}",
            session.getId(),
            session.getAgentId(),
            register.getCode(),
            session.getOpeningCash()
        );
    }
}
