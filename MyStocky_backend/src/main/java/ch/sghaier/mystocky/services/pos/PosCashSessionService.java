package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.pos.PosCashMovementDto;
import ch.sghaier.mystocky.dto.pos.PosCashSessionResponse;
import ch.sghaier.mystocky.dto.pos.PosCashSessionSyncRequest;
import ch.sghaier.mystocky.domain.entity.PosCashRegisterJpa;
import ch.sghaier.mystocky.domain.entity.CashMovement;
import ch.sghaier.mystocky.domain.entity.PosCashSessionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPosCashSessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPosCashSessionSpecifications;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PosCashSessionService {
    public static final String STATUS_PENDING_APPROVAL = "PENDING_APPROVAL";
    public static final String STATUS_OPEN = "OPEN";
    public static final String STATUS_CLOSED = "CLOSED";
    public static final String STATUS_REJECTED = "REJECTED";
    private static final String APPROVAL_NOT_REQUIRED = "NOT_REQUIRED";
    private static final String APPROVAL_PENDING = "PENDING";
    private static final String APPROVAL_APPROVED = "APPROVED";
    private static final String APPROVAL_REJECTED = "REJECTED";

    private final JpaPosCashSessionRepository repository;
    private final PosCashRegisterService cashRegisterService;
    private final PosCashSessionPolicyService policyService;

    @Transactional
    public PosCashSessionResponse syncAgentSession(PosCashSessionSyncRequest request, String agentId) {
        String sessionId = normalizeRequired(request.getId(), "Identifiant session obligatoire");
        String normalizedAgentId = normalizeRequired(agentId, "Agent obligatoire");
        LocalDateTime now = LocalDateTime.now();
        PosCashRegisterJpa register = cashRegisterService.resolveForSessionRequest(request, normalizedAgentId);

        PosCashSessionJpa session = repository.findByAgentIdAndSessionId(normalizedAgentId, sessionId)
                .orElseGet(() -> {
                    PosCashSessionJpa s = new PosCashSessionJpa();
                    s.setId(UUID.randomUUID().toString());
                    s.setSessionId(sessionId);
                    s.setAgentId(normalizedAgentId);
                    s.setCreatedAt(now);
                    return s;
                });

        applyRegister(session, register);
        session.setOpenedAt(request.getOpenedAt());
        session.setClosedAt(request.getClosedAt());
        session.setOpeningCash(safe(request.getOpeningCash()));
        session.setCountedCash(request.getCountedCash());
        session.setCloseNote(trimToNull(request.getCloseNote()));
        
        List<CashMovement> movements = session.getMovements();
        if (movements == null) {
            movements = new ArrayList<>();
            session.setMovements(movements);
        }
        movements.clear();
        movements.addAll(toMovements(request.getMovements()));
        
        session.setStatus(request.getClosedAt() == null ? STATUS_OPEN : STATUS_CLOSED);
        if (!hasText(session.getApprovalStatus())) {
            session.setApprovalStatus(APPROVAL_NOT_REQUIRED);
        }
        refreshDerivedAmounts(session);
        session.setUpdatedAt(now);

        PosCashSessionJpa saved = repository.save(session);
        cashRegisterService.reflectSessionState(saved);
        return toResponse(saved);
    }

    @Transactional
    public PosCashSessionResponse requestOpenSession(PosCashSessionSyncRequest request, String agentId) {
        String sessionId = normalizeRequired(request.getId(), "Identifiant session obligatoire");
        String normalizedAgentId = normalizeRequired(agentId, "Agent obligatoire");
        LocalDateTime now = LocalDateTime.now();
        PosCashRegisterJpa register = cashRegisterService.resolveForSessionRequest(request, normalizedAgentId);

        var openSession = repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc(normalizedAgentId, STATUS_OPEN);
        if (openSession.isPresent()) {
            return toResponse(openSession.get());
        }

        var pendingSession = repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc(normalizedAgentId, STATUS_PENDING_APPROVAL);
        if (pendingSession.isPresent()) {
            return toResponse(pendingSession.get());
        }

        assertCashRegisterCanOpen(register, normalizedAgentId, sessionId);

        PosCashSessionJpa session = repository.findByAgentIdAndSessionId(normalizedAgentId, sessionId)
                .orElseGet(() -> {
                    PosCashSessionJpa s = new PosCashSessionJpa();
                    s.setId(UUID.randomUUID().toString());
                    s.setSessionId(sessionId);
                    s.setAgentId(normalizedAgentId);
                    s.setCreatedAt(now);
                    return s;
                });

        if (STATUS_OPEN.equalsIgnoreCase(session.getStatus())) {
            return toResponse(session);
        }

        if (STATUS_PENDING_APPROVAL.equalsIgnoreCase(session.getStatus())) {
            return toResponse(session);
        }

        applyRegister(session, register);
        session.setOpenedAt(request.getOpenedAt());
        session.setClosedAt(null);
        session.setOpeningCash(safe(request.getOpeningCash()));
        session.setCountedCash(null);
        
        List<CashMovement> movements = session.getMovements();
        if (movements == null) {
            movements = new ArrayList<>();
            session.setMovements(movements);
        }
        movements.clear();
        movements.addAll(toMovements(request.getMovements()));

        if (!policyService.requiresAdminApproval(register)) {
            session.setStatus(STATUS_OPEN);
            session.setApprovalStatus(APPROVAL_NOT_REQUIRED);
            session.setCloseNote("Ouverture caisse sans approbation requise");

            if ((session.getOpeningCash() == null || session.getOpeningCash().equals(BigDecimal.ZERO))) {
                BigDecimal defaultAmount = policyService.getOpeningAmount(register);
                if (defaultAmount != null && defaultAmount.compareTo(BigDecimal.ZERO) > 0) {
                    session.setOpeningCash(defaultAmount);
                }
            }
        } else {
            session.setStatus(STATUS_PENDING_APPROVAL);
            session.setApprovalStatus(APPROVAL_PENDING);
            session.setCloseNote("Demande ouverture caisse en attente d'approbation admin");
        }

        session.setApprovalUserId(null);
        session.setApprovedAt(null);
        session.setRejectedAt(null);
        refreshDerivedAmounts(session);
        session.setUpdatedAt(now);

        PosCashSessionJpa saved = repository.save(session);
        cashRegisterService.reflectSessionState(saved);
        return toResponse(saved);
    }

    @Transactional
    public PosCashSessionResponse approveOpenRequest(String identifier, String adminId) {
        PosCashSessionJpa session = findSession(identifier);
        if (!STATUS_PENDING_APPROVAL.equalsIgnoreCase(session.getStatus())) {
            throw new IllegalStateException("La session n'est pas en attente d'approbation");
        }
        LocalDateTime now = LocalDateTime.now();
        session.setStatus(STATUS_OPEN);
        session.setClosedAt(null);
        session.setApprovalStatus(APPROVAL_APPROVED);
        session.setApprovalUserId(trimToNull(adminId));
        session.setApprovedAt(now);
        session.setRejectedAt(null);
        session.setCloseNote("Ouverture approuvee");
        session.setUpdatedAt(now);
        refreshDerivedAmounts(session);
        PosCashSessionJpa saved = repository.save(session);
        cashRegisterService.reflectSessionState(saved);
        return toResponse(saved);
    }

    @Transactional
    public PosCashSessionResponse rejectOpenRequest(String identifier, String adminId) {
        PosCashSessionJpa session = findSession(identifier);
        if (!STATUS_PENDING_APPROVAL.equalsIgnoreCase(session.getStatus())) {
            throw new IllegalStateException("La session n'est pas en attente d'approbation");
        }
        LocalDateTime now = LocalDateTime.now();
        session.setStatus(STATUS_REJECTED);
        session.setClosedAt(now);
        session.setApprovalStatus(APPROVAL_REJECTED);
        session.setApprovalUserId(trimToNull(adminId));
        session.setApprovedAt(null);
        session.setRejectedAt(now);
        session.setCloseNote("Ouverture refusée");
        session.setUpdatedAt(now);
        refreshDerivedAmounts(session);
        PosCashSessionJpa saved = repository.save(session);
        cashRegisterService.reflectSessionState(saved);
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public PosCashSessionResponse getOpenSessionForAgent(String agentId) {
        return repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc(normalizeRequired(agentId, "Agent obligatoire"), STATUS_OPEN)
                .map(this::toResponse)
                .orElse(null);
    }

    @Transactional(readOnly = true)
    public PosCashSessionResponse getSession(String identifier) {
        return toResponse(findSession(identifier));
    }

    private PosCashSessionJpa findSession(String identifier) {
        String normalized = normalizeRequired(identifier, "Identifiant session obligatoire");
        return repository.findById(normalized)
                .or(() -> repository.findBySessionId(normalized))
                .orElseThrow(() -> new IllegalArgumentException("Session caisse introuvable"));
    }

    @Transactional(readOnly = true)
    public PagedResponse<PosCashSessionResponse> listSessions(
            int page,
            int pageSize,
            String agentId,
            String cashRegisterId,
            String status,
            LocalDate dateDebut,
            LocalDate dateFin
    ) {
        int safePage = Math.max(page, 0);
        int safePageSize = Math.max(1, Math.min(pageSize, 100));
        PageRequest pageable = PageRequest.of(
                safePage,
                safePageSize,
                Sort.by(Sort.Direction.DESC, "openedAt")
        );

        Specification<PosCashSessionJpa> spec = JpaPosCashSessionSpecifications.buildSearch(
                agentId,
                cashRegisterId,
                status,
                dateDebut,
                dateFin
        );

        Page<PosCashSessionJpa> result = repository.findAll(spec, pageable);

        List<PosCashSessionResponse> content = result.getContent().stream()
                .map(this::toResponse)
                .toList();

        return PagedResponse.<PosCashSessionResponse>builder()
                .content(content)
                .page(safePage)
                .pageSize(safePageSize)
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .hasNext(result.hasNext())
                .hasPrevious(result.hasPrevious())
                .build();
    }

    private void assertCashRegisterCanOpen(PosCashRegisterJpa register, String agentId, String sessionId) {
        ensureRegisterUsable(register);

        repository.findFirstByCashRegisterIdAndStatusOrderByOpenedAtDesc(register.getId(), STATUS_OPEN)
                .filter(existing -> !sameSession(existing, agentId, sessionId))
                .ifPresent(existing -> {
                    throw new IllegalStateException("Cette caisse POS est deja ouverte par un autre utilisateur");
                });

        repository.findFirstByCashRegisterIdAndStatusOrderByOpenedAtDesc(register.getId(), STATUS_PENDING_APPROVAL)
                .filter(existing -> !sameSession(existing, agentId, sessionId))
                .ifPresent(existing -> {
                    throw new IllegalStateException("Cette caisse POS a deja une demande d'ouverture en attente");
                });
    }

    private void ensureRegisterUsable(PosCashRegisterJpa register) {
        if (register == null || !hasText(register.getId())) {
            throw new IllegalArgumentException("Caisse POS obligatoire");
        }
        if (PosCashRegisterJpa.STATUS_BLOCKED.equalsIgnoreCase(register.getStatus())) {
            throw new IllegalStateException("Cette caisse POS est bloquee");
        }
        if (PosCashRegisterJpa.STATUS_ARCHIVED.equalsIgnoreCase(register.getStatus())) {
            throw new IllegalStateException("Cette caisse POS est archivee");
        }
    }

    private boolean sameSession(PosCashSessionJpa session, String agentId, String sessionId) {
        return session != null
                && agentId.equals(session.getAgentId())
                && sessionId.equals(session.getSessionId());
    }

    private void applyRegister(PosCashSessionJpa session, PosCashRegisterJpa register) {
        session.setCashRegisterId(register.getId());
        session.setCashRegisterCode(register.getCode());
        session.setCashRegisterName(register.getName());
        session.setSiteId(register.getSiteId());
    }

    private void refreshDerivedAmounts(PosCashSessionJpa session) {
        BigDecimal opening = safe(session.getOpeningCash());
        BigDecimal cashSales = sumByType(session.getMovements(), "CASH_SALE");
        BigDecimal cashRefunds = sumByType(session.getMovements(), "CASH_REFUND");
        BigDecimal cashIn = sumByType(session.getMovements(), "CASH_IN");
        BigDecimal cashOut = sumByType(session.getMovements(), "CASH_OUT");
        BigDecimal expected = opening.add(cashSales).add(cashIn).subtract(cashRefunds).subtract(cashOut);
        session.setExpectedCash(expected);
        session.setVariance(session.getCountedCash() == null ? BigDecimal.ZERO : session.getCountedCash().subtract(expected));
    }

    private BigDecimal sumByType(List<CashMovement> movements, String type) {
        if (movements == null || movements.isEmpty()) {
            return BigDecimal.ZERO;
        }
        return movements.stream()
                .filter(item -> item != null && type.equalsIgnoreCase(item.getType()))
                .map(item -> safe(item.getAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private List<CashMovement> toMovements(List<PosCashMovementDto> source) {
        if (source == null || source.isEmpty()) {
            return new ArrayList<>();
        }
        return source.stream()
                .map(item -> {
                    CashMovement m = new CashMovement();
                    m.setMovementId(trimToNull(item.getId()));
                    m.setType(normalizeRequired(item.getType(), "Type mouvement obligatoire").toUpperCase());
                    m.setAmount(safe(item.getAmount()));
                    m.setFactureId(trimToNull(item.getFactureId()));
                    m.setReference(trimToNull(item.getReference()));
                    m.setCreatedAt(item.getCreatedAt() == null ? LocalDateTime.now() : item.getCreatedAt());
                    return m;
                })
                .toList();
    }

    private PosCashSessionResponse toResponse(PosCashSessionJpa session) {
        return PosCashSessionResponse.builder()
                .id(session.getId())
                .sessionId(session.getSessionId())
                .agentId(session.getAgentId())
                .cashRegisterId(session.getCashRegisterId())
                .cashRegisterCode(session.getCashRegisterCode())
                .cashRegisterName(session.getCashRegisterName())
                .siteId(session.getSiteId())
                .status(session.getStatus())
                .openedAt(session.getOpenedAt())
                .closedAt(session.getClosedAt())
                .openingCash(safe(session.getOpeningCash()))
                .countedCash(session.getCountedCash())
                .expectedCash(safe(session.getExpectedCash()))
                .variance(safe(session.getVariance()))
                .closeNote(session.getCloseNote())
                .approvalStatus(resolveApprovalStatus(session))
                .approvalUserId(session.getApprovalUserId())
                .approvedAt(session.getApprovedAt())
                .rejectedAt(session.getRejectedAt())
                .movements(toMovementResponses(session.getMovements()))
                .createdAt(session.getCreatedAt())
                .updatedAt(session.getUpdatedAt())
                .build();
    }

    private String resolveApprovalStatus(PosCashSessionJpa session) {
        if (hasText(session.getApprovalStatus())) {
            return session.getApprovalStatus();
        }
        if (STATUS_PENDING_APPROVAL.equalsIgnoreCase(session.getStatus())) {
            return APPROVAL_PENDING;
        }
        if (STATUS_REJECTED.equalsIgnoreCase(session.getStatus())) {
            return APPROVAL_REJECTED;
        }
        return APPROVAL_NOT_REQUIRED;
    }

    private List<PosCashMovementDto> toMovementResponses(List<CashMovement> movements) {
        if (movements == null || movements.isEmpty()) {
            return List.of();
        }
        return movements.stream()
                .map(item -> PosCashMovementDto.builder()
                        .id(item.getMovementId())
                        .type(item.getType())
                        .amount(safe(item.getAmount()))
                        .factureId(item.getFactureId())
                        .reference(item.getReference())
                        .createdAt(item.getCreatedAt())
                        .build())
                .toList();
    }

    private BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private String normalizeRequired(String value, String message) {
        String normalized = trimToNull(value);
        if (normalized == null) {
            throw new IllegalArgumentException(message);
        }
        return normalized;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
}
