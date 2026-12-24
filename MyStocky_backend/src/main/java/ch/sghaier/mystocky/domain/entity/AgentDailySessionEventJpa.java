package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "agent_daily_session_events", indexes = {
    @Index(name = "idx_event_session_timestamp", columnList = "sessionId, timestamp"),
    @Index(name = "idx_event_agent_date", columnList = "agentId, sessionDate")
})
public class AgentDailySessionEventJpa {

    @Id
    private String id;

    @Column(nullable = false)
    private String sessionId;

    private String agentId;

    private LocalDate sessionDate;

    private String eventType;

    private Double amount;

    private LocalDateTime timestamp;

    public AgentDailySessionEventJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }

    public String getAgentId() { return agentId; }
    public void setAgentId(String agentId) { this.agentId = agentId; }

    public LocalDate getSessionDate() { return sessionDate; }
    public void setSessionDate(LocalDate sessionDate) { this.sessionDate = sessionDate; }

    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }

    public Double getAmount() { return amount; }
    public void setAmount(Double amount) { this.amount = amount; }

    public LocalDateTime getTimestamp() { return timestamp; }
    public void setTimestamp(LocalDateTime timestamp) { this.timestamp = timestamp; }
}
