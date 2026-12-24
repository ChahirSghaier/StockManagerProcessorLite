package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionDetailResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionEventResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionSearchRequest;
import ch.sghaier.mystocky.dto.pos.AgentSessionInvoiceItem;
import ch.sghaier.mystocky.dto.pos.AgentSessionPaymentItem;
import ch.sghaier.mystocky.dto.pos.AgentSessionReturnItem;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionEventJpa;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoicePaymentJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionEventRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionSpecifications;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class SessionQueryFacade {

    private final JpaAgentDailySessionRepository repository;
    private final JpaAgentDailySessionEventRepository eventRepository;
    private final JpaInvoiceRepository jpaInvoiceRepository;
    private final JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    private final JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    private final SessionEventWriter eventWriter;

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;

    public Page<AgentDailySessionResponse> getHistory(String agentId, int page, int size) {
        return repository
                .findByAgentId(agentId, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "sessionDate")))
                .map(this::toResponse);
    }

    public Page<AgentDailySessionResponse> getAllSessions(int page, int size) {
        return repository
                .findAllByOrderByOpenedAtDesc(PageRequest.of(page, size))
                .map(this::toResponse);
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
        var req = new AgentDailySessionSearchRequest(agentId, status, presenceStatus, period, dateFrom, dateTo);
        int safePage = sanitizePage(page);
        int safeSize = sanitizePageSize(size);

        Page<AgentDailySessionJpa> pageResult = repository.findAll(
                JpaAgentDailySessionSpecifications.search(req),
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "sessionDate", "openedAt"))
        );

        List<AgentDailySessionResponse> content = pageResult.getContent().stream()
                .map(this::toResponse)
                .toList();

        return paged(content, safePage, safeSize, pageResult.getTotalElements());
    }

    public AgentDailySessionDetailResponse getSessionDetail(String sessionId, int page, int size) {
        AgentDailySessionJpa session = repository.findById(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Session agent introuvable : " + sessionId));

        int safePage = sanitizePage(page);
        int safeSize = sanitizePageSize(size);

        PagedResponse<AgentSessionInvoiceItem> invoices = getSessionInvoices(sessionId, safePage, safeSize);
        PagedResponse<AgentSessionPaymentItem> payments = getSessionPayments(sessionId, safePage, safeSize);
        PagedResponse<AgentSessionReturnItem> returns = getSessionReturns(sessionId, safePage, safeSize);
        PagedResponse<AgentDailySessionEventResponse> activity = getSessionActivity(sessionId, safePage, safeSize);

        BigDecimal totalSold = invoices.getContent().stream()
                .map(AgentSessionInvoiceItem::getMontantTTC)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalCollected = payments.getContent().stream()
                .map(AgentSessionPaymentItem::getMontant)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return AgentDailySessionDetailResponse.builder()
                .session(toResponse(session))
                .invoices(invoices)
                .payments(payments)
                .returns(returns)
                .activity(activity)
                .firstActivityAt(session.getFirstActivityAt() != null ? session.getFirstActivityAt() : session.getOpenedAt())
                .lastActivityAt(session.getLastActivityAt() != null ? session.getLastActivityAt() : session.getClosedAt())
                .durationMinutes(durationMinutes(session))
                .totalSold(totalSold)
                .totalCollected(totalCollected)
                .remainingToCollect(totalSold.subtract(totalCollected).max(BigDecimal.ZERO))
                .build();
    }

    public PagedResponse<AgentDailySessionEventResponse> getSessionActivity(String sessionId, int page, int size) {
        int safePage = sanitizePage(page);
        int safeSize = sanitizePageSize(size);
        Page<AgentDailySessionEventJpa> events = eventRepository.findBySessionIdOrderByTimestampDesc(
                sessionId,
                PageRequest.of(safePage, safeSize)
        );
        return paged(
                events.getContent().stream().map(eventWriter::toEventResponse).toList(),
                safePage,
                safeSize,
                events.getTotalElements()
        );
    }

    private PagedResponse<AgentSessionInvoiceItem> getSessionInvoices(
            String sessionId,
            int page,
            int size
    ) {
        Page<InvoiceJpa> jpaPage = jpaInvoiceRepository.findBySessionId(
                sessionId,
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "dateCreation"))
        );
        List<AgentSessionInvoiceItem> content = jpaPage.getContent().stream()
                .map(this::toInvoiceItem)
                .toList();
        return paged(content, page, size, jpaPage.getTotalElements());
    }

    private PagedResponse<AgentSessionPaymentItem> getSessionPayments(
            String sessionId,
            int page,
            int size
    ) {
        List<AgentSessionPaymentItem> allItems = jpaInvoicePaymentRepository
                .findByInvoiceSessionId(sessionId)
                .stream()
                .map(this::toPaymentItem)
                .toList();
        return pageList(allItems, page, size);
    }

    private PagedResponse<AgentSessionReturnItem> getSessionReturns(
            String sessionId,
            int page,
            int size
    ) {
        List<AgentSessionReturnItem> allItems = jpaInvoiceReturnRepository
                .findByInvoiceSessionId(sessionId)
                .stream()
                .map(this::toReturnItem)
                .toList();
        return pageList(allItems, page, size);
    }

    private TypeFacture toType(String type) {
        try { return TypeFacture.valueOf(type); } catch (Exception e) { return TypeFacture.VENTE; }
    }

    private FactureStatus toStatus(String statut) {
        try { return FactureStatus.valueOf(statut); } catch (Exception e) { return FactureStatus.EN_ATTENTE; }
    }

    private static ModePaiement toModePaiement(String value) {
        if (value == null) return ModePaiement.ESPECES;
        try { return ModePaiement.valueOf(value.toUpperCase(java.util.Locale.ROOT)); } catch (Exception e) { return ModePaiement.ESPECES; }
    }

    private BigDecimal toBigDecimal(Double value) {
        return value == null ? BigDecimal.ZERO : BigDecimal.valueOf(value);
    }

    private AgentSessionInvoiceItem toInvoiceItem(InvoiceJpa inv) {
        return AgentSessionInvoiceItem.builder()
                .id(inv.getId())
                .numeroFacture(inv.getNumeroFacture())
                .type(toType(inv.getType()))
                .statut(toStatus(inv.getStatut()))
                .montantTTC(toBigDecimal(inv.getMontantTtc()))
                .montantPaye(toBigDecimal(inv.getMontantPaye()))
                .resteAPayer(toBigDecimal(inv.getMontantTtc()).subtract(toBigDecimal(inv.getMontantPaye())))
                .dateCreation(inv.getDateCreation())
                .build();
    }

    private AgentSessionPaymentItem toPaymentItem(InvoicePaymentJpa payment) {
        InvoiceJpa inv = payment.getInvoice();
        return AgentSessionPaymentItem.builder()
                .invoiceId(inv.getId())
                .numeroFacture(inv.getNumeroFacture())
                .modePaiement(toModePaiement(payment.getModePaiement()))
                .montant(toBigDecimal(payment.getMontant()))
                .cumulPaye(toBigDecimal(payment.getCumulPaye()))
                .resteApresPaiement(toBigDecimal(payment.getResteApresPaiement()))
                .reference(payment.getReference())
                .datePaiement(payment.getDatePaiement())
                .build();
    }

    private AgentSessionReturnItem toReturnItem(InvoiceReturnJpa retour) {
        InvoiceJpa inv = retour.getInvoice();
        return AgentSessionReturnItem.builder()
                .invoiceId(inv.getId())
                .numeroFacture(inv.getNumeroFacture())
                .produitId(retour.getProductId())
                .nomProduit(retour.getNomProduit())
                .unite(retour.getUnite())
                .quantite(retour.getQuantite())
                .montantAvoir(toBigDecimal(retour.getMontantAvoir()))
                .actif(!Boolean.FALSE.equals(retour.getActif()))
                .dateRetour(retour.getDateRetour())
                .build();
    }

    private <T> PagedResponse<T> pageList(List<T> items, int page, int size) {
        List<T> safeItems = items == null ? List.of() : items;
        int from = Math.min(page * size, safeItems.size());
        int to = Math.min(from + size, safeItems.size());
        return paged(safeItems.subList(from, to), page, size, safeItems.size());
    }

    private <T> PagedResponse<T> paged(List<T> content, int page, int size, long total) {
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / (double) size);
        return PagedResponse.<T>builder()
                .content(content)
                .page(page)
                .pageSize(size)
                .totalElements(total)
                .totalPages(totalPages)
                .hasNext(page + 1 < totalPages)
                .hasPrevious(page > 0 && totalPages > 0)
                .build();
    }

    private long durationMinutes(AgentDailySessionJpa session) {
        LocalDateTime start = session.getOpenedAt();
        LocalDateTime end = session.getClosedAt() != null ? session.getClosedAt() : LocalDateTime.now();
        if (start == null || end == null || end.isBefore(start)) {
            return 0L;
        }
        return Duration.between(start, end).toMinutes();
    }

    private int sanitizePage(int value) {
        return Math.max(0, value);
    }

    private int sanitizePageSize(int value) {
        if (value <= 0) {
            return DEFAULT_PAGE_SIZE;
        }
        return Math.min(value, MAX_PAGE_SIZE);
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
