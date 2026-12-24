package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.pos.PosCashMovementDto;
import ch.sghaier.mystocky.dto.pos.PosCashSessionResponse;
import ch.sghaier.mystocky.dto.pos.PosCashSessionSyncRequest;
import ch.sghaier.mystocky.domain.entity.PosCashRegisterJpa;
import ch.sghaier.mystocky.domain.entity.PosCashSessionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPosCashSessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PosCashSessionServiceTest {

    @Mock
    private JpaPosCashSessionRepository repository;

    @Mock
    private PosCashRegisterService cashRegisterService;

    @Mock
    private PosCashSessionPolicyService policyService;

    @InjectMocks
    private PosCashSessionService service;

    private PosCashRegisterJpa register;

    @BeforeEach
    void setUp() {
        register = new PosCashRegisterJpa();
        register.setId("register-1");
        register.setCode("POS-AGENT-1");
        register.setName("Caisse principale");
        register.setSiteId("site-1");
        register.setStatus(PosCashRegisterJpa.STATUS_ACTIVE);
    }

    @Test
    void requestOpenSessionShouldCreatePendingApprovalAndComputeExpectedCash() {
        PosCashSessionSyncRequest request = baseRequest("session-1", new BigDecimal("100.00"));
        request.setMovements(List.of(
                movement("cash_sale", "25.00"),
                movement("CASH_IN", "10.00"),
                movement("cash_refund", "5.00"),
                movement("CASH_OUT", "8.00")
        ));

        when(repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc("agent-1", PosCashSessionService.STATUS_OPEN))
                .thenReturn(Optional.empty());
        when(repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc("agent-1", PosCashSessionService.STATUS_PENDING_APPROVAL))
                .thenReturn(Optional.empty());
        when(repository.findByAgentIdAndSessionId("agent-1", "session-1")).thenReturn(Optional.empty());
        when(cashRegisterService.resolveForSessionRequest(request, "agent-1")).thenReturn(register);
        when(policyService.requiresAdminApproval(register)).thenReturn(true);
        mockSaveWithId();

        PosCashSessionResponse response = service.requestOpenSession(request, "agent-1");

        assertEquals(PosCashSessionService.STATUS_PENDING_APPROVAL, response.getStatus());
        assertEquals("PENDING", response.getApprovalStatus());
        assertEquals("agent-1", response.getAgentId());
        assertEquals(0, response.getOpeningCash().compareTo(new BigDecimal("100.00")));
        assertEquals(0, response.getExpectedCash().compareTo(new BigDecimal("122.00")));
        assertEquals(0, response.getVariance().compareTo(BigDecimal.ZERO));
        assertEquals(4, response.getMovements().size());
        assertEquals("CASH_SALE", response.getMovements().get(0).getType());
    }

    @Test
    void requestOpenSessionShouldReturnExistingPendingRequestWithoutCreatingDuplicate() {
        PosCashSessionJpa pending = new PosCashSessionJpa();
        pending.setId("db-pending");
        pending.setSessionId("session-pending");
        pending.setAgentId("agent-1");
        pending.setStatus(PosCashSessionService.STATUS_PENDING_APPROVAL);
        pending.setApprovalStatus("PENDING");
        pending.setOpenedAt(LocalDateTime.now());
        pending.setOpeningCash(new BigDecimal("50.00"));

        when(repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc("agent-1", PosCashSessionService.STATUS_OPEN))
                .thenReturn(Optional.empty());
        when(repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc("agent-1", PosCashSessionService.STATUS_PENDING_APPROVAL))
                .thenReturn(Optional.of(pending));
        when(cashRegisterService.resolveForSessionRequest(any(PosCashSessionSyncRequest.class), any(String.class)))
                .thenReturn(register);

        PosCashSessionResponse response = service.requestOpenSession(baseRequest("new-session", BigDecimal.TEN), "agent-1");

        assertEquals("db-pending", response.getId());
        assertEquals(PosCashSessionService.STATUS_PENDING_APPROVAL, response.getStatus());
        verify(repository, never()).save(any());
    }

    @Test
    void approveOpenRequestShouldOpenSessionAndStoreApprover() {
        PosCashSessionJpa pending = new PosCashSessionJpa();
        pending.setId("db-1");
        pending.setSessionId("session-1");
        pending.setAgentId("agent-1");
        pending.setStatus(PosCashSessionService.STATUS_PENDING_APPROVAL);
        pending.setApprovalStatus("PENDING");
        pending.setOpenedAt(LocalDateTime.now());
        pending.setOpeningCash(new BigDecimal("100.00"));

        when(repository.findById("db-1")).thenReturn(Optional.of(pending));
        mockSaveWithId();

        PosCashSessionResponse response = service.approveOpenRequest("db-1", "admin-1");

        assertEquals(PosCashSessionService.STATUS_OPEN, response.getStatus());
        assertEquals("APPROVED", response.getApprovalStatus());
        assertEquals("admin-1", response.getApprovalUserId());
        assertNotNull(response.getApprovedAt());
        assertNull(response.getRejectedAt());
        assertEquals("Ouverture approuvee", response.getCloseNote());
    }

    @Test
    void syncAgentSessionShouldCloseSessionAndComputeCashVariance() {
        PosCashSessionSyncRequest request = baseRequest("session-close", new BigDecimal("50.00"));
        request.setClosedAt(LocalDateTime.now());
        request.setCountedCash(new BigDecimal("70.00"));
        request.setMovements(List.of(
                movement("CASH_SALE", "30.00"),
                movement("CASH_OUT", "5.00")
        ));

        when(repository.findByAgentIdAndSessionId("agent-1", "session-close")).thenReturn(Optional.empty());
        when(cashRegisterService.resolveForSessionRequest(request, "agent-1")).thenReturn(register);
        mockSaveWithId();

        PosCashSessionResponse response = service.syncAgentSession(request, "agent-1");

        assertEquals(PosCashSessionService.STATUS_CLOSED, response.getStatus());
        assertEquals("NOT_REQUIRED", response.getApprovalStatus());
        assertEquals(0, response.getExpectedCash().compareTo(new BigDecimal("75.00")));
        assertEquals(0, response.getVariance().compareTo(new BigDecimal("-5.00")));
    }

    @Test
    void getOpenSessionForAgentShouldReturnNullWhenNoSessionIsOpen() {
        when(repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc("agent-1", PosCashSessionService.STATUS_OPEN))
                .thenReturn(Optional.empty());

        PosCashSessionResponse response = service.getOpenSessionForAgent("agent-1");

        assertNull(response);
    }

    @Test
    void getOpenSessionForAgentShouldRejectBlankAgentId() {
        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> service.getOpenSessionForAgent(" ")
        );

        assertEquals("Agent obligatoire", ex.getMessage());
    }

    private PosCashSessionSyncRequest baseRequest(String sessionId, BigDecimal openingCash) {
        return PosCashSessionSyncRequest.builder()
                .id(sessionId)
                .openedAt(LocalDateTime.now().minusMinutes(10))
                .openingCash(openingCash)
                .build();
    }

    private PosCashMovementDto movement(String type, String amount) {
        return PosCashMovementDto.builder()
                .id(type + "-" + amount)
                .type(type)
                .amount(new BigDecimal(amount))
                .createdAt(LocalDateTime.now())
                .build();
    }

    private void mockSaveWithId() {
        when(repository.save(any(PosCashSessionJpa.class))).thenAnswer(invocation -> {
            PosCashSessionJpa session = invocation.getArgument(0);
            if (session.getId() == null) {
                session.setId("db-" + session.getSessionId());
            }
            return session;
        });
    }
}
