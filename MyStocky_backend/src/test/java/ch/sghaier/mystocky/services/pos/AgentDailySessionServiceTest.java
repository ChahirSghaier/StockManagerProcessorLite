package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.SessionStatus;
import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionEventRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AgentDailySessionServiceTest {

    @Mock
    private JpaAgentDailySessionRepository repository;

    @Mock
    private JpaAgentDailySessionEventRepository eventRepository;

    @Mock
    private JpaUserRepository userRepository;
    @Mock
    private JpaInvoiceRepository jpaInvoiceRepository;
    @Mock
    private JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    @Mock
    private JpaInvoiceReturnRepository jpaInvoiceReturnRepository;

    @Mock
    private SessionEventWriter eventWriter;

    @InjectMocks
    private AgentDailySessionService service;

    @Test
    void getCurrentSessionShouldReturnNullWhenNoSessionIsOpenToday() {
        LocalDate today = LocalDate.now();
        when(repository.findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                "agent-1", today, SessionStatus.OPEN)).thenReturn(Optional.empty());

        AgentDailySessionResponse response = service.getCurrentSession("agent-1");

        assertNull(response);
        verify(repository).findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                "agent-1", today, SessionStatus.OPEN);
    }

    @Test
    void getCurrentSessionShouldReturnOpenSessionForToday() {
        LocalDate today = LocalDate.now();
        AgentDailySessionJpa session = new AgentDailySessionJpa();
        session.setId("session-today");
        session.setAgentId("agent-1");
        session.setSessionDate(today);
        session.setStatus(SessionStatus.OPEN);
        session.setOpenedAt(today.atTime(8, 0));
        when(repository.findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                "agent-1", today, SessionStatus.OPEN)).thenReturn(Optional.of(session));

        AgentDailySessionResponse response = service.getCurrentSession("agent-1");

        assertNotNull(response);
        assertEquals("session-today", response.getId());
        assertEquals(today, response.getSessionDate());
        assertEquals("OPEN", response.getStatus());
    }

    @Test
    void getCurrentSessionShouldIgnoreClosedSessionForToday() {
        LocalDate today = LocalDate.now();
        when(repository.findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                "agent-1", today, SessionStatus.OPEN)).thenReturn(Optional.empty());

        AgentDailySessionResponse response = service.getCurrentSession("agent-1");

        assertNull(response);
        verify(repository).findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                "agent-1", today, SessionStatus.OPEN);
    }

    @Test
    void getCurrentSessionShouldIgnoreOpenSessionFromAnotherDate() {
        LocalDate today = LocalDate.now();
        when(repository.findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                "agent-1", today, SessionStatus.OPEN)).thenReturn(Optional.empty());

        AgentDailySessionResponse response = service.getCurrentSession("agent-1");

        assertNull(response);
        verify(repository).findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                "agent-1", today, SessionStatus.OPEN);
    }

    @Test
    void getCurrentSessionShouldPropagateRepositoryErrors() {
        when(repository.findFirstByAgentIdAndSessionDateAndStatusOrderByOpenedAtDesc(
                "agent-1", LocalDate.now(), SessionStatus.OPEN))
                .thenThrow(new IllegalStateException("repository unavailable"));

        assertThrows(IllegalStateException.class, () -> service.getCurrentSession("agent-1"));
    }

    @Test
    void prepareDailySessionsShouldCreateAbsentPreparedSessionsForActiveAgents() {
        LocalDate date = LocalDate.of(2026, 6, 2);
        UserJpa agent = new UserJpa();
        agent.setId("agent-1");
        agent.setUsername("ahmed");
        agent.setNom("Ahmed");
        agent.setRole("AGENT");
        agent.setActif(true);

        when(userRepository.findActiveByRole("AGENT")).thenReturn(List.of(agent));
        when(repository.findByAgentIdAndSessionDate("agent-1", date)).thenReturn(Optional.empty());
        when(repository.save(any(AgentDailySessionJpa.class))).thenAnswer(invocation -> {
            AgentDailySessionJpa session = invocation.getArgument(0);
            session.setId("session-1");
            return session;
        });

        int created = service.prepareDailySessions(date);

        assertEquals(1, created);
        ArgumentCaptor<AgentDailySessionJpa> captor = ArgumentCaptor.forClass(AgentDailySessionJpa.class);
        verify(repository).save(captor.capture());
        AgentDailySessionJpa saved = captor.getValue();
        assertEquals("agent-1", saved.getAgentId());
        assertEquals("Ahmed", saved.getAgentName());
        assertEquals(date, saved.getSessionDate());
        assertEquals(SessionStatus.CLOSED, saved.getStatus());
        assertEquals("ABSENT", saved.getPresenceStatus());
        assertFalse(Boolean.TRUE.equals(saved.getAutoClosed()));
        assertNotNull(saved.getPreparedAt());
        assertEquals(date.atTime(7, 30), saved.getExpectedOpenAt());
        assertEquals(date.atTime(17, 30), saved.getExpectedCloseAt());
        assertNull(saved.getOpenedAt());
    }

    @Test
    void openSessionShouldActivatePreparedAbsentSessionWithoutCreatingDuplicate() {
        LocalDate today = LocalDate.now();
        AgentDailySessionJpa prepared = new AgentDailySessionJpa();
        prepared.setId("session-1");
        prepared.setAgentId("agent-1");
        prepared.setAgentName("Ahmed");
        prepared.setSessionDate(today);
        prepared.setStatus(SessionStatus.CLOSED);
        prepared.setPresenceStatus("ABSENT");
        prepared.setAutoClosed(false);
        prepared.setExpectedOpenAt(today.atTime(7, 30));
        prepared.setExpectedCloseAt(today.atTime(17, 30));

        when(repository.findByAgentIdAndSessionDate("agent-1", today)).thenReturn(Optional.of(prepared));
        when(repository.save(any(AgentDailySessionJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AgentDailySessionResponse response = service.openSession("agent-1", "Ahmed", null, null);

        assertEquals("session-1", response.getId());
        assertEquals("OPEN", response.getStatus());
        assertEquals("PRESENT", response.getPresenceStatus());
        assertFalse(Boolean.TRUE.equals(response.getAutoClosed()));
        assertNotNull(response.getOpenedAt());
        assertNull(response.getClosedAt());
        verify(repository).save(prepared);
    }

    @Test
    void closeDailySessionsAutomaticallyShouldAutoCloseOpenAndMarkAbsentSessions() {
        LocalDate date = LocalDate.of(2026, 6, 2);
        AgentDailySessionJpa open = new AgentDailySessionJpa();
        open.setId("session-open");
        open.setAgentId("agent-present");
        open.setSessionDate(date);
        open.setStatus(SessionStatus.OPEN);
        open.setPresenceStatus("PRESENT");

        AgentDailySessionJpa absent = new AgentDailySessionJpa();
        absent.setId("session-absent");
        absent.setAgentId("agent-absent");
        absent.setSessionDate(date);
        absent.setStatus(SessionStatus.CLOSED);
        absent.setPresenceStatus("ABSENT");

        when(repository.findBySessionDateAndStatus(date, SessionStatus.OPEN)).thenReturn(List.of(open));
        when(repository.findBySessionDate(date)).thenReturn(List.of(open, absent));
        when(repository.save(any(AgentDailySessionJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        int processed = service.closeDailySessionsAutomatically(date);

        assertEquals(2, processed);
        assertEquals(SessionStatus.CLOSED, open.getStatus());
        assertEquals("PRESENT", open.getPresenceStatus());
        assertTrue(Boolean.TRUE.equals(open.getAutoClosed()));
        assertNotNull(open.getClosedAt());
        assertEquals(SessionStatus.CLOSED, absent.getStatus());
        assertEquals("ABSENT", absent.getPresenceStatus());
        assertEquals(date.atTime(17, 30), absent.getClosedAt());
    }
}
