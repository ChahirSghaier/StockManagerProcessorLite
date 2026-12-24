package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.pos.AgentDailySessionEventResponse;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionEventJpa;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaAgentDailySessionEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class SessionEventWriter {

    private final JpaAgentDailySessionEventRepository eventRepository;

    @Transactional
    public void recordEvent(
            AgentDailySessionJpa session,
            String type,
            String entityType,
            String entityId,
            String label,
            String details,
            BigDecimal amount
    ) {
        if (session == null || session.getId() == null) {
            return;
        }
        AgentDailySessionEventJpa event = new AgentDailySessionEventJpa();
        event.setId(UUID.randomUUID().toString());
        event.setSessionId(session.getId());
        event.setAgentId(session.getAgentId());
        event.setSessionDate(session.getSessionDate());
        event.setEventType(type);
        event.setAmount(amount != null ? amount.doubleValue() : null);
        event.setTimestamp(LocalDateTime.now());
        eventRepository.save(event);
    }

    public AgentDailySessionEventResponse toEventResponse(AgentDailySessionEventJpa event) {
        return AgentDailySessionEventResponse.builder()
                .id(event.getId())
                .sessionId(event.getSessionId())
                .agentId(event.getAgentId())
                .eventType(event.getEventType())
                .entityType(null)
                .entityId(null)
                .label(null)
                .details(null)
                .amount(toBigDecimal(event.getAmount()))
                .timestamp(event.getTimestamp())
                .build();
    }

    public void touchActivity(AgentDailySessionJpa session) {
        LocalDateTime now = LocalDateTime.now();
        if (session.getFirstActivityAt() == null) {
            session.setFirstActivityAt(now);
        }
        session.setLastActivityAt(now);
    }

    private BigDecimal toBigDecimal(Double value) {
        return value == null ? BigDecimal.ZERO : BigDecimal.valueOf(value);
    }
}
