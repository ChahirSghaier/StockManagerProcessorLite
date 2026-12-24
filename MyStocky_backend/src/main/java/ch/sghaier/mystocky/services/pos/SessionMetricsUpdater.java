package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.entity.SessionStatus;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Slf4j
public class SessionMetricsUpdater {

    private final JpaAgentDailySessionRepository repository;
    private final SessionEventWriter eventWriter;

    @Transactional
    public void recordSale(String agentId, BigDecimal amount) {
        repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc(agentId, SessionStatus.OPEN)
                .ifPresent(session -> {
                    session.setSalesInvoiceCount(session.getSalesInvoiceCount() + 1);
                    session.setTotalSalesAmount(toDouble(toBigDecimal(session.getTotalSalesAmount()).add(safe(amount))));
                    eventWriter.touchActivity(session);
                    session.setUpdatedAt(LocalDateTime.now());
                    AgentDailySessionJpa saved = repository.save(session);
                    eventWriter.recordEvent(saved, "SALE", "FACTURE", null, "Facture vente", "Vente creee ou validee", safe(amount));
                });
    }

    @Transactional
    public void recordPayment(String agentId, BigDecimal amount) {
        repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc(agentId, SessionStatus.OPEN)
                .ifPresent(session -> {
                    session.setPaymentCount(session.getPaymentCount() + 1);
                    session.setTotalRevenue(toDouble(toBigDecimal(session.getTotalRevenue()).add(safe(amount))));
                    eventWriter.touchActivity(session);
                    session.setUpdatedAt(LocalDateTime.now());
                    AgentDailySessionJpa saved = repository.save(session);
                    eventWriter.recordEvent(saved, "PAYMENT", "FACTURE", null, "Paiement", "Encaissement facture", safe(amount));
                });
    }

    @Transactional
    public void recordReturn(String agentId) {
        repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc(agentId, SessionStatus.OPEN)
                .ifPresent(session -> {
                    session.setReturnCount(session.getReturnCount() + 1);
                    eventWriter.touchActivity(session);
                    session.setUpdatedAt(LocalDateTime.now());
                    AgentDailySessionJpa saved = repository.save(session);
                    eventWriter.recordEvent(saved, "RETURN", "FACTURE", null, "Retour produit", "Retour facture traite", null);
                });
    }

    @Transactional
    public void recordStockTransfer(String agentId, String details) {
        repository.findFirstByAgentIdAndStatusOrderByOpenedAtDesc(agentId, SessionStatus.OPEN)
                .ifPresent(session -> {
                    session.setStockTransferCount(session.getStockTransferCount() + 1);
                    eventWriter.touchActivity(session);
                    session.setUpdatedAt(LocalDateTime.now());
                    AgentDailySessionJpa saved = repository.save(session);
                    eventWriter.recordEvent(saved, "STOCK_TRANSFER", "STOCK", null, "Transfert stock", details, null);
                });
    }

    private BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private double toDouble(BigDecimal value) {
        return value != null ? value.doubleValue() : 0.0;
    }

    private BigDecimal toBigDecimal(Double value) {
        return value == null ? BigDecimal.ZERO : BigDecimal.valueOf(value);
    }
}
