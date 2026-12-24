package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionDetailResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionEventResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionRequest;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionResponse;
import ch.sghaier.mystocky.dto.pos.AgentPresenceSummaryResponse;

import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.SessionStatus;
import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.services.CompanyConfigService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class AgentDailySessionService {

    private final JpaAgentDailySessionRepository repository;
    private final JpaUserRepository userRepository;
    private final SessionEventWriter eventWriter;
    private final SessionMetricsUpdater metricsUpdater;
    private final SessionQueryFacade queryFacade;
    private final CompanyConfigService companyConfigService;

    private static final String PRESENCE_PRESENT = "PRESENT";
    private static final String PRESENCE_ABSENT = "ABSENT";
    private static final String PRESENCE_SUSPENDED = "SUSPENDED";
    private static final String PRESENCE_DISABLED = "DISABLED";
    private static final LocalTime WORKDAY_START = LocalTime.of(7, 30);
    private static final LocalTime WORKDAY_END = LocalTime.of(17, 30);


    @Transactional
    public AgentDailySessionResponse openSession(String agentId, String agentName,
                                                  String siteId, AgentDailySessionRequest request) {
        LocalDate today = LocalDate.now();
        var existing = repository.findByAgentIdAndSessionDate(agentId, today);
        if (existing.isPresent()) {
            AgentDailySessionJpa session = existing.get();
            if (SessionStatus.OPEN == session.getStatus()) {
                log.info("Session deja ouverte pour l'agent {} le {}", agentId, today);
                return toResponse(session);
            }

            LocalDateTime now = LocalDateTime.now();
            session.setAgentName(StringUtils.hasText(agentName) ? agentName : session.getAgentName());
            session.setSiteId(StringUtils.hasText(siteId) ? siteId : session.getSiteId());
            session.setStatus(SessionStatus.OPEN);
            session.setPresenceStatus(PRESENCE_PRESENT);
            session.setAutoClosed(false);
            session.setOpenedAt(now);
            session.setClosedAt(null);
            session.setLinkedCashSessionId(request != null ? request.getLinkedCashSessionId() : session.getLinkedCashSessionId());
            session.setFirstActivityAt(session.getFirstActivityAt() != null ? session.getFirstActivityAt() : now);
            session.setLastActivityAt(now);
            session.setUpdatedAt(now);
            AgentDailySessionJpa saved = repository.save(session);
            eventWriter.recordEvent(saved, "OPEN", "AGENT_SESSION", saved.getId(), "Connexion agent", "Presence confirmee", null);
            log.info("Session journaliere activee : agent={}, date={}, id={}", agentId, today, saved.getId());
            return toResponse(saved);
        }

        LocalDateTime now = LocalDateTime.now();
        AgentDailySessionJpa session = new AgentDailySessionJpa();
        session.setId(UUID.randomUUID().toString());
        session.setAgentId(agentId);
        session.setAgentName(agentName);
        session.setSiteId(siteId);
        session.setSessionDate(today);
        session.setStatus(SessionStatus.OPEN);
        session.setPresenceStatus(PRESENCE_PRESENT);
        session.setAutoClosed(false);
        session.setPreparedAt(now);
        session.setExpectedOpenAt(today.atTime(WORKDAY_START));
        session.setExpectedCloseAt(today.atTime(WORKDAY_END));
        session.setOpenedAt(now);
        session.setLinkedCashSessionId(request != null ? request.getLinkedCashSessionId() : null);
        session.setSalesInvoiceCount(0);
        session.setPaymentCount(0);
        session.setTotalRevenue(0.0);
        session.setReturnCount(0);
        session.setStockTransferCount(0);
        session.setTotalSalesAmount(0.0);
        session.setTotalReturnAmount(0.0);
        session.setRefundCount(0);
        session.setTotalRefundAmount(0.0);
        session.setFirstActivityAt(now);
        session.setLastActivityAt(now);
        session.setCreatedAt(now);
        session.setUpdatedAt(now);

        AgentDailySessionJpa saved = repository.save(session);
        eventWriter.recordEvent(saved, "OPEN", "AGENT_SESSION", saved.getId(), "Ouverture session", "Debut de journee", null);
        log.info("Session journaliere ouverte : agent={}, date={}, id={}", agentId, today, saved.getId());
        return toResponse(saved);
    }

    @Transactional
    public AgentDailySessionResponse closeSession(String agentId, AgentDailySessionRequest request) {
        AgentDailySessionJpa session = repository
                .findFirstByAgentIdAndStatusOrderByOpenedAtDesc(agentId, SessionStatus.OPEN)
                .orElseThrow(() -> new IllegalStateException("Aucune session ouverte pour l'agent : " + agentId));

        session.setStatus(SessionStatus.CLOSED);
        session.setPresenceStatus(PRESENCE_PRESENT);
        session.setAutoClosed(false);
        session.setClosedAt(LocalDateTime.now());
        session.setUpdatedAt(LocalDateTime.now());
        if (request != null && request.getCloseNote() != null) {
            session.setCloseNote(request.getCloseNote());
        }

        AgentDailySessionJpa saved = repository.save(session);
        eventWriter.recordEvent(saved, "CLOSE", "AGENT_SESSION", saved.getId(), "Cloture session", saved.getCloseNote(), null);
        log.info("Session journaliere fermee : agent={}, id={}", agentId, saved.getId());
        return toResponse(saved);
    }

    @Transactional
    public int prepareDailySessions(LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now();
        LocalDateTime now = LocalDateTime.now();
        List<UserJpa> agents = userRepository.findActiveByRole("AGENT");
        int created = 0;

        for (UserJpa agent : agents) {
            if (agent == null || !StringUtils.hasText(agent.getId())) {
                continue;
            }
            if (repository.findByAgentIdAndSessionDate(agent.getId(), targetDate).isPresent()) {
                continue;
            }

            AgentDailySessionJpa session = new AgentDailySessionJpa();
            session.setId(UUID.randomUUID().toString());
            session.setAgentId(agent.getId());
            session.setAgentName(resolveUserDisplayName(agent));
            session.setSessionDate(targetDate);
            session.setStatus(SessionStatus.CLOSED);
            session.setPresenceStatus(PRESENCE_ABSENT);
            session.setAutoClosed(false);
            session.setPreparedAt(now);
            session.setExpectedOpenAt(targetDate.atTime(WORKDAY_START));
            session.setExpectedCloseAt(targetDate.atTime(WORKDAY_END));
            session.setSalesInvoiceCount(0);
            session.setPaymentCount(0);
            session.setTotalRevenue(0.0);
            session.setReturnCount(0);
            session.setStockTransferCount(0);
            session.setTotalSalesAmount(0.0);
            session.setTotalReturnAmount(0.0);
            session.setRefundCount(0);
            session.setTotalRefundAmount(0.0);
            session.setCreatedAt(now);
            session.setUpdatedAt(now);

            AgentDailySessionJpa saved = repository.save(session);
            eventWriter.recordEvent(saved, "PREPARE", "AGENT_SESSION", saved.getId(), "Session preparee", "Agent attendu a 07:30", null);
            created++;
        }

        log.info("Sessions agents preparees : date={}, created={}", targetDate, created);
        return created;
    }

    @Transactional
    public int closeDailySessionsAutomatically(LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now();
        LocalDateTime now = LocalDateTime.now();

        List<AgentDailySessionJpa> openSessions = repository.findBySessionDateAndStatus(targetDate, SessionStatus.OPEN);
        for (AgentDailySessionJpa session : openSessions) {
            session.setStatus(SessionStatus.CLOSED);
            session.setPresenceStatus(PRESENCE_PRESENT);
            session.setAutoClosed(true);
            session.setClosedAt(now);
            session.setUpdatedAt(now);
            AgentDailySessionJpa saved = repository.save(session);
            eventWriter.recordEvent(saved, "AUTO_CLOSE", "AGENT_SESSION", saved.getId(), "Cloture automatique", "Fin de journee 17:30", null);
        }

        List<AgentDailySessionJpa> absentSessions = repository.findBySessionDate(targetDate).stream()
                .filter(s -> PRESENCE_ABSENT.equals(s.getPresenceStatus()) && s.getOpenedAt() == null)
                .toList();
        for (AgentDailySessionJpa session : absentSessions) {
            session.setStatus(SessionStatus.CLOSED);
            session.setPresenceStatus(PRESENCE_ABSENT);
            session.setClosedAt(targetDate.atTime(WORKDAY_END));
            session.setUpdatedAt(now);
            AgentDailySessionJpa saved = repository.save(session);
            eventWriter.recordEvent(saved, "ABSENT", "AGENT_SESSION", saved.getId(), "Agent absent", "Aucune connexion detectee", null);
        }

        int processed = openSessions.size() + absentSessions.size();
        log.info("Cloture automatique sessions agents : date={}, openClosed={}, absentMarked={}",
                targetDate, openSessions.size(), absentSessions.size());
        return processed;
    }

    @Transactional
    public void markAdministrativePresence(String agentId, String agentName, String presenceStatus, String details) {
        if (!StringUtils.hasText(agentId) || !StringUtils.hasText(presenceStatus)) {
            return;
        }

        String normalizedPresence = presenceStatus.trim().toUpperCase();
        if (!PRESENCE_SUSPENDED.equals(normalizedPresence) && !PRESENCE_DISABLED.equals(normalizedPresence)) {
            return;
        }

        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();
        AgentDailySessionJpa session = repository.findByAgentIdAndSessionDate(agentId, today)
                .orElseGet(() -> {
                    AgentDailySessionJpa s = new AgentDailySessionJpa();
                    s.setId(UUID.randomUUID().toString());
                    s.setAgentId(agentId);
                    s.setAgentName(agentName);
                    s.setSessionDate(today);
                    s.setPreparedAt(now);
                    s.setExpectedOpenAt(today.atTime(WORKDAY_START));
                    s.setExpectedCloseAt(today.atTime(WORKDAY_END));
                    s.setSalesInvoiceCount(0);
                    s.setPaymentCount(0);
                    s.setTotalRevenue(0.0);
                    s.setReturnCount(0);
                    s.setStockTransferCount(0);
                    s.setTotalSalesAmount(0.0);
                    s.setTotalReturnAmount(0.0);
                    s.setRefundCount(0);
                    s.setTotalRefundAmount(0.0);
                    s.setCreatedAt(now);
                    return s;
                });

        session.setAgentName(StringUtils.hasText(agentName) ? agentName : session.getAgentName());
        session.setStatus(SessionStatus.CLOSED);
        session.setPresenceStatus(normalizedPresence);
        session.setAutoClosed(false);
        if (session.getClosedAt() == null) {
            session.setClosedAt(now);
        }
        session.setLastActivityAt(now);
        session.setUpdatedAt(now);
        AgentDailySessionJpa saved = repository.save(session);
        String eventType = PRESENCE_SUSPENDED.equals(normalizedPresence) ? "SUSPEND" : "DISABLE";
        String label = PRESENCE_SUSPENDED.equals(normalizedPresence) ? "Utilisateur suspendu" : "Utilisateur desactive";
        eventWriter.recordEvent(saved, eventType, "USER", agentId, label, details, null);
    }

    public AgentPresenceSummaryResponse getPresenceSummary(LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now();

        List<AgentDailySessionJpa> todaySessions = repository.findBySessionDate(targetDate);

        long present = todaySessions.stream()
                .filter(s -> PRESENCE_PRESENT.equals(s.getPresenceStatus()))
                .count();
        long absent = todaySessions.stream()
                .filter(s -> PRESENCE_ABSENT.equals(s.getPresenceStatus()))
                .count();
        long suspended = todaySessions.stream()
                .filter(s -> PRESENCE_SUSPENDED.equals(s.getPresenceStatus())
                        || PRESENCE_DISABLED.equals(s.getPresenceStatus()))
                .count();
        long opened = todaySessions.stream()
                .filter(s -> SessionStatus.OPEN == s.getStatus())
                .count();
        long autoClosed = todaySessions.stream()
                .filter(s -> Boolean.TRUE.equals(s.getAutoClosed()))
                .count();

        long totalAgents = userRepository.countByRoleAndActifTrue("AGENT");

        return AgentPresenceSummaryResponse.builder()
                .agentsPresent(present)
                .agentsAbsent(absent)
                .agentsSuspended(suspended)
                .sessionsOpened(opened)
                .sessionsAutoClosed(autoClosed)
                .totalAgents(totalAgents)
                .build();
    }

    public AgentDailySessionResponse getCurrentSession(String agentId) {
        return repository
                .findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                        agentId, LocalDate.now(), SessionStatus.OPEN)
                .map(this::toResponse)
                .orElse(null);
    }

    public Page<AgentDailySessionResponse> getHistory(String agentId, int page, int size) {
        return queryFacade.getHistory(agentId, page, size);
    }

    public Page<AgentDailySessionResponse> getAllSessions(int page, int size) {
        return queryFacade.getAllSessions(page, size);
    }

    public PagedResponse<AgentDailySessionResponse> searchSessions(
            String agentId,
            String status,
            String presenceStatus,
            String period,
            LocalDate dateFrom,
            LocalDate dateTo,
            int page,
            int size
    ) {
        return queryFacade.searchSessions(agentId, status, presenceStatus, period, dateFrom, dateTo, page, size);
    }

    public AgentDailySessionDetailResponse getSessionDetail(String sessionId, int page, int size) {
        return queryFacade.getSessionDetail(sessionId, page, size);
    }

    public PagedResponse<AgentDailySessionEventResponse> getSessionActivity(String sessionId, int page, int size) {
        return queryFacade.getSessionActivity(sessionId, page, size);
    }

    @Transactional
    public void recordSale(String agentId, BigDecimal amount) {
        metricsUpdater.recordSale(agentId, amount);
    }

    @Transactional
    public void recordPayment(String agentId, BigDecimal amount) {
        metricsUpdater.recordPayment(agentId, amount);
    }

    @Transactional
    public void recordReturn(String agentId) {
        metricsUpdater.recordReturn(agentId);
    }

    @Transactional
    public void recordStockTransfer(String agentId, String details) {
        metricsUpdater.recordStockTransfer(agentId, details);
    }

    public boolean hasOpenSession(String agentId) {
        return repository.existsByAgentIdAndSessionDateAndStatus(agentId, LocalDate.now(), SessionStatus.OPEN);
    }

    public Optional<String> findOpenSessionId(String agentId) {
        return repository
                .findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                        agentId, LocalDate.now(), SessionStatus.OPEN)
                .map(AgentDailySessionJpa::getId);
    }

    private BigDecimal toBigDecimal(Double value) {
        return value == null ? BigDecimal.ZERO : BigDecimal.valueOf(value);
    }

    private long durationMinutes(AgentDailySessionJpa session) {
        LocalDateTime start = session.getOpenedAt();
        LocalDateTime end = session.getClosedAt() != null ? session.getClosedAt() : LocalDateTime.now();
        if (start == null || end == null || end.isBefore(start)) {
            return 0L;
        }
        return Duration.between(start, end).toMinutes();
    }

    private String resolveUserDisplayName(UserJpa user) {
        if (user == null) {
            return "Agent";
        }
        if (StringUtils.hasText(user.getNom())) {
            return user.getNom();
        }
        if (StringUtils.hasText(user.getUsername())) {
            return user.getUsername();
        }
        return user.getEmail();
    }

    @Transactional
    public void recordRefund(String agentId, BigDecimal amount) {
        if (!StringUtils.hasText(agentId) || amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        LocalDate today = LocalDate.now();
        repository.findByAgentIdAndSessionDate(agentId, today).ifPresent(session -> {
            if (SessionStatus.OPEN == session.getStatus()) {
                session.setRefundCount(session.getRefundCount() + 1);
                session.setTotalRefundAmount(
                        toBigDecimal(session.getTotalRefundAmount()).add(amount).doubleValue()
                );
                session.setLastActivityAt(LocalDateTime.now());
                session.setUpdatedAt(LocalDateTime.now());
                AgentDailySessionJpa saved = repository.save(session);
                eventWriter.recordEvent(saved, "REFUND", "USER", agentId, "Remboursement facture", amount.toPlainString() + " " + companyConfigService.getCurrency(), null);
            }
        });
    }

    private AgentDailySessionResponse toResponse(AgentDailySessionJpa s) {
        return AgentDailySessionResponse.builder()
                .id(s.getId())
                .agentId(s.getAgentId())
                .agentName(s.getAgentName())
                .siteId(s.getSiteId())
                .sessionDate(s.getSessionDate())
                .status(s.getStatus() != null ? s.getStatus().name() : null)
                .presenceStatus(s.getPresenceStatus())
                .autoClosed(Boolean.TRUE.equals(s.getAutoClosed()))
                .preparedAt(s.getPreparedAt())
                .expectedOpenAt(s.getExpectedOpenAt())
                .expectedCloseAt(s.getExpectedCloseAt())
                .openedAt(s.getOpenedAt())
                .closedAt(s.getClosedAt())
                .salesInvoiceCount(s.getSalesInvoiceCount())
                .paymentCount(s.getPaymentCount())
                .totalRevenue(toBigDecimal(s.getTotalRevenue()))
                .returnCount(s.getReturnCount())
                .stockTransferCount(s.getStockTransferCount())
                .totalSalesAmount(toBigDecimal(s.getTotalSalesAmount()))
                .totalReturnAmount(toBigDecimal(s.getTotalReturnAmount()))
                .refundCount(s.getRefundCount())
                .totalRefundAmount(toBigDecimal(s.getTotalRefundAmount()))
                .remainingToCollect(toBigDecimal(s.getTotalSalesAmount()).subtract(toBigDecimal(s.getTotalRevenue())).max(BigDecimal.ZERO))
                .durationMinutes(durationMinutes(s))
                .firstActivityAt(s.getFirstActivityAt())
                .lastActivityAt(s.getLastActivityAt())
                .closeNote(s.getCloseNote())
                .linkedCashSessionId(s.getLinkedCashSessionId())
                .createdAt(s.getCreatedAt())
                .updatedAt(s.getUpdatedAt())
                .build();
    }
}
