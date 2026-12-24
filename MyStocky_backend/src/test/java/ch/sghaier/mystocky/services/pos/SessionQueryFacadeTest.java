package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.domain.entity.AgentDailySessionEventJpa;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoicePaymentJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import ch.sghaier.mystocky.domain.entity.SessionStatus;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionEventRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionDetailResponse;
import ch.sghaier.mystocky.dto.pos.AgentSessionInvoiceItem;
import ch.sghaier.mystocky.dto.pos.AgentSessionPaymentItem;
import ch.sghaier.mystocky.dto.pos.AgentSessionReturnItem;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

/**
 * S22-C — Canonical session read path.
 * Critical test: two sessions for the same agent on the same day must be strictly separated.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SessionQueryFacadeTest {

    @Mock
    private JpaAgentDailySessionRepository repository;
    @Mock
    private JpaAgentDailySessionEventRepository eventRepository;
    @Mock
    private JpaInvoiceRepository jpaInvoiceRepository;
    @Mock
    private JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    @Mock
    private JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    @Mock
    private SessionEventWriter eventWriter;

    private SessionQueryFacade facade;

    private static final String AGENT_ID = "agent-001";
    private static final String SESSION_1_ID = "session-1";
    private static final String SESSION_2_ID = "session-2";

    @BeforeEach
    void setUp() {
        facade = new SessionQueryFacade(
                repository, eventRepository, jpaInvoiceRepository,
                jpaInvoicePaymentRepository, jpaInvoiceReturnRepository, eventWriter
        );
    }

    // ─── Helper: build a session entity ──────────────────────────────────

    private AgentDailySessionJpa buildSession(String id, LocalDate date, LocalDateTime openedAt, LocalDateTime closedAt) {
        AgentDailySessionJpa s = new AgentDailySessionJpa();
        s.setId(id);
        s.setAgentId(AGENT_ID);
        s.setAgentName("Agent Test");
        s.setSessionDate(date);
        s.setStatus(closedAt != null ? SessionStatus.CLOSED : SessionStatus.OPEN);
        s.setOpenedAt(openedAt);
        s.setClosedAt(closedAt);
        return s;
    }

    // ─── Helper: build an invoice entity ─────────────────────────────────

    private InvoiceJpa buildInvoice(String id, String numero, String sessionId, LocalDateTime dateCreation) {
        InvoiceJpa inv = new InvoiceJpa();
        inv.setId(id);
        inv.setNumeroFacture(numero);
        inv.setType("VENTE");
        inv.setStatut("VALIDEE");
        inv.setAgentId(AGENT_ID);
        inv.setSessionId(sessionId);
        inv.setDateCreation(dateCreation);
        inv.setMontantTtc(100.0);
        return inv;
    }

    // ─── Helper: build a payment entity ──────────────────────────────────

    private InvoicePaymentJpa buildPayment(InvoiceJpa invoice, Double montant) {
        InvoicePaymentJpa p = new InvoicePaymentJpa();
        p.setInvoice(invoice);
        p.setMontant(montant);
        p.setModePaiement("ESPECES");
        p.setDatePaiement(invoice.getDateCreation().plusMinutes(5));
        return p;
    }

    // ─── Helper: build a return entity ───────────────────────────────────

    private InvoiceReturnJpa buildReturn(InvoiceJpa invoice) {
        InvoiceReturnJpa r = new InvoiceReturnJpa();
        r.setInvoice(invoice);
        r.setProductId("prod-1");
        r.setNomProduit("Produit Test");
        r.setQuantite(1d);
        r.setMontantAvoir(10.0);
        r.setDateRetour(invoice.getDateCreation().plusMinutes(10));
        return r;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // CRITICAL TEST: Two sessions, same agent, same day
    // ═══════════════════════════════════════════════════════════════════════

    @Test
    void twoSessionsSameAgentSameDay_invoicesMustBeStrictlySeparated() {
        LocalDate today = LocalDate.now();

        // Session 1: 08:00 → 12:00
        AgentDailySessionJpa session1 = buildSession(SESSION_1_ID, today,
                today.atTime(8, 0), today.atTime(12, 0));
        // Session 2: 13:00 → 17:00
        AgentDailySessionJpa session2 = buildSession(SESSION_2_ID, today,
                today.atTime(13, 0), today.atTime(17, 0));

        // Invoice A belongs to session 1
        InvoiceJpa invoiceA = buildInvoice("inv-A", "FAC-001", SESSION_1_ID,
                today.atTime(9, 30));
        // Invoice B belongs to session 2
        InvoiceJpa invoiceB = buildInvoice("inv-B", "FAC-002", SESSION_2_ID,
                today.atTime(14, 0));

        // Session lookup
        when(repository.findById(SESSION_1_ID)).thenReturn(Optional.of(session1));
        when(repository.findById(SESSION_2_ID)).thenReturn(Optional.of(session2));

        // Invoice queries — canonical: by sessionId
        when(jpaInvoiceRepository.findBySessionId(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(invoiceA)));
        when(jpaInvoiceRepository.findBySessionId(eq(SESSION_2_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(invoiceB)));

        // Payment queries — canonical: by invoice.sessionId
        when(jpaInvoicePaymentRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of(buildPayment(invoiceA, 100.0)));
        when(jpaInvoicePaymentRepository.findByInvoiceSessionId(SESSION_2_ID))
                .thenReturn(List.of(buildPayment(invoiceB, 100.0)));

        // Return queries — canonical: by invoice.sessionId
        when(jpaInvoiceReturnRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of());
        when(jpaInvoiceReturnRepository.findByInvoiceSessionId(SESSION_2_ID))
                .thenReturn(List.of());

        // Activity queries
        when(eventRepository.findBySessionIdOrderByTimestampDesc(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(eventRepository.findBySessionIdOrderByTimestampDesc(eq(SESSION_2_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        // ── Query session 1 ──
        AgentDailySessionDetailResponse detail1 = facade.getSessionDetail(SESSION_1_ID, 0, 20);

        assertEquals(1, detail1.getInvoices().getContent().size());
        assertEquals("FAC-001", detail1.getInvoices().getContent().get(0).getNumeroFacture());
        assertEquals(1, detail1.getPayments().getContent().size());

        // ── Query session 2 ──
        AgentDailySessionDetailResponse detail2 = facade.getSessionDetail(SESSION_2_ID, 0, 20);

        assertEquals(1, detail2.getInvoices().getContent().size());
        assertEquals("FAC-002", detail2.getInvoices().getContent().get(0).getNumeroFacture());
        assertEquals(1, detail2.getPayments().getContent().size());
    }

    @Test
    void twoSessionsSameAgentSameDay_paymentsMustBeStrictlySeparated() {
        LocalDate today = LocalDate.now();

        AgentDailySessionJpa session1 = buildSession(SESSION_1_ID, today,
                today.atTime(8, 0), today.atTime(12, 0));
        AgentDailySessionJpa session2 = buildSession(SESSION_2_ID, today,
                today.atTime(13, 0), today.atTime(17, 0));

        InvoiceJpa invoiceA = buildInvoice("inv-A", "FAC-001", SESSION_1_ID,
                today.atTime(9, 30));
        InvoiceJpa invoiceB = buildInvoice("inv-B", "FAC-002", SESSION_2_ID,
                today.atTime(14, 0));

        when(repository.findById(SESSION_1_ID)).thenReturn(Optional.of(session1));
        when(repository.findById(SESSION_2_ID)).thenReturn(Optional.of(session2));

        when(jpaInvoiceRepository.findBySessionId(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(invoiceA)));
        when(jpaInvoiceRepository.findBySessionId(eq(SESSION_2_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(invoiceB)));

        // Two payments for session 1, one for session 2
        InvoicePaymentJpa pay1 = buildPayment(invoiceA, 50.0);
        InvoicePaymentJpa pay2 = buildPayment(invoiceA, 50.0);
        InvoicePaymentJpa pay3 = buildPayment(invoiceB, 100.0);

        when(jpaInvoicePaymentRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of(pay1, pay2));
        when(jpaInvoicePaymentRepository.findByInvoiceSessionId(SESSION_2_ID))
                .thenReturn(List.of(pay3));

        when(jpaInvoiceReturnRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of());
        when(jpaInvoiceReturnRepository.findByInvoiceSessionId(SESSION_2_ID))
                .thenReturn(List.of());

        when(eventRepository.findBySessionIdOrderByTimestampDesc(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(eventRepository.findBySessionIdOrderByTimestampDesc(eq(SESSION_2_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        AgentDailySessionDetailResponse detail1 = facade.getSessionDetail(SESSION_1_ID, 0, 20);
        AgentDailySessionDetailResponse detail2 = facade.getSessionDetail(SESSION_2_ID, 0, 20);

        assertEquals(2, detail1.getPayments().getContent().size());
        assertEquals(1, detail2.getPayments().getContent().size());
        assertEquals("FAC-002", detail2.getPayments().getContent().get(0).getNumeroFacture());
    }

    @Test
    void twoSessionsSameAgentSameDay_returnsMustBeStrictlySeparated() {
        LocalDate today = LocalDate.now();

        AgentDailySessionJpa session1 = buildSession(SESSION_1_ID, today,
                today.atTime(8, 0), today.atTime(12, 0));
        AgentDailySessionJpa session2 = buildSession(SESSION_2_ID, today,
                today.atTime(13, 0), today.atTime(17, 0));

        InvoiceJpa invoiceA = buildInvoice("inv-A", "FAC-001", SESSION_1_ID,
                today.atTime(9, 30));
        InvoiceJpa invoiceB = buildInvoice("inv-B", "FAC-002", SESSION_2_ID,
                today.atTime(14, 0));

        when(repository.findById(SESSION_1_ID)).thenReturn(Optional.of(session1));
        when(repository.findById(SESSION_2_ID)).thenReturn(Optional.of(session2));

        when(jpaInvoiceRepository.findBySessionId(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(invoiceA)));
        when(jpaInvoiceRepository.findBySessionId(eq(SESSION_2_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(invoiceB)));

        when(jpaInvoicePaymentRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of());
        when(jpaInvoicePaymentRepository.findByInvoiceSessionId(SESSION_2_ID))
                .thenReturn(List.of());

        // Return for session 1 only
        InvoiceReturnJpa ret1 = buildReturn(invoiceA);
        when(jpaInvoiceReturnRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of(ret1));
        when(jpaInvoiceReturnRepository.findByInvoiceSessionId(SESSION_2_ID))
                .thenReturn(List.of());

        when(eventRepository.findBySessionIdOrderByTimestampDesc(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(eventRepository.findBySessionIdOrderByTimestampDesc(eq(SESSION_2_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        AgentDailySessionDetailResponse detail1 = facade.getSessionDetail(SESSION_1_ID, 0, 20);
        AgentDailySessionDetailResponse detail2 = facade.getSessionDetail(SESSION_2_ID, 0, 20);

        assertEquals(1, detail1.getReturns().getContent().size());
        assertEquals("FAC-001", detail1.getReturns().getContent().get(0).getNumeroFacture());
        assertEquals(0, detail2.getReturns().getContent().size());
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Totals must be computed from session-scoped data, not page-scoped
    // ═══════════════════════════════════════════════════════════════════════

    @Test
    void sessionDetail_totalsReflectSessionScopedData() {
        LocalDate today = LocalDate.now();
        AgentDailySessionJpa session = buildSession(SESSION_1_ID, today,
                today.atTime(8, 0), today.atTime(12, 0));

        InvoiceJpa inv1 = buildInvoice("inv-1", "FAC-001", SESSION_1_ID, today.atTime(9, 0));
        inv1.setMontantTtc(200.0);
        InvoiceJpa inv2 = buildInvoice("inv-2", "FAC-002", SESSION_1_ID, today.atTime(10, 0));
        inv2.setMontantTtc(300.0);

        when(repository.findById(SESSION_1_ID)).thenReturn(Optional.of(session));
        when(jpaInvoiceRepository.findBySessionId(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(inv1, inv2)));

        InvoicePaymentJpa pay1 = buildPayment(inv1, 200.0);
        when(jpaInvoicePaymentRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of(pay1));

        when(jpaInvoiceReturnRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of());
        when(eventRepository.findBySessionIdOrderByTimestampDesc(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        AgentDailySessionDetailResponse detail = facade.getSessionDetail(SESSION_1_ID, 0, 20);

        assertEquals(new BigDecimal("500.0"), detail.getTotalSold());
        assertEquals(new BigDecimal("200.0"), detail.getTotalCollected());
        assertEquals(new BigDecimal("300.0"), detail.getRemainingToCollect());
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Empty session returns empty results (no fallback)
    // ═══════════════════════════════════════════════════════════════════════

    @Test
    void sessionWithNoInvoices_returnsEmptyLists() {
        LocalDate today = LocalDate.now();
        AgentDailySessionJpa session = buildSession(SESSION_1_ID, today,
                today.atTime(8, 0), null);

        when(repository.findById(SESSION_1_ID)).thenReturn(Optional.of(session));
        when(jpaInvoiceRepository.findBySessionId(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(jpaInvoicePaymentRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of());
        when(jpaInvoiceReturnRepository.findByInvoiceSessionId(SESSION_1_ID))
                .thenReturn(List.of());
        when(eventRepository.findBySessionIdOrderByTimestampDesc(eq(SESSION_1_ID), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        AgentDailySessionDetailResponse detail = facade.getSessionDetail(SESSION_1_ID, 0, 20);

        assertTrue(detail.getInvoices().getContent().isEmpty());
        assertTrue(detail.getPayments().getContent().isEmpty());
        assertTrue(detail.getReturns().getContent().isEmpty());
        assertEquals(BigDecimal.ZERO, detail.getTotalSold());
        assertEquals(BigDecimal.ZERO, detail.getTotalCollected());
    }
}
