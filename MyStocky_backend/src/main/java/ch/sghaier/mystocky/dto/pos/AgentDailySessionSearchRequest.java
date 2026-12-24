package ch.sghaier.mystocky.dto.pos;

import ch.sghaier.mystocky.domain.entity.SessionStatus;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;

public class AgentDailySessionSearchRequest {

    private final String agentId;
    private final SessionStatus status;
    private final String presenceStatus;
    private final LocalDate dateFrom;
    private final LocalDate dateTo;

    public AgentDailySessionSearchRequest(
            String agentId,
            String status,
            String presenceStatus,
            String period,
            LocalDate dateFrom,
            LocalDate dateTo
    ) {
        this.agentId = agentId;
        this.status = parseStatus(status);
        this.presenceStatus = presenceStatus;
        DateRange range = resolveRange(period, dateFrom, dateTo);
        this.dateFrom = range != null ? range.start() : null;
        this.dateTo = range != null ? range.end() : null;
    }

    public String getAgentId() { return agentId; }
    public SessionStatus getStatus() { return status; }
    public String getPresenceStatus() { return presenceStatus; }
    public LocalDate getDateFrom() { return dateFrom; }
    public LocalDate getDateTo() { return dateTo; }

    private static SessionStatus parseStatus(String status) {
        if (status == null || status.isBlank()) return null;
        try { return SessionStatus.valueOf(status.trim().toUpperCase()); }
        catch (IllegalArgumentException e) { return null; }
    }

    private static DateRange resolveRange(String period, LocalDate dateFrom, LocalDate dateTo) {
        if (dateFrom != null || dateTo != null) {
            LocalDate start = dateFrom != null ? dateFrom : LocalDate.now();
            LocalDate end = dateTo != null ? dateTo : start;
            if (end.isBefore(start)) {
                throw new IllegalArgumentException("dateTo doit etre superieure ou egale a dateFrom");
            }
            return new DateRange(start, end);
        }

        LocalDate today = LocalDate.now();
        String normalized = period == null ? "TODAY" : period.trim().toUpperCase();
        return switch (normalized) {
            case "WEEK" -> new DateRange(
                    today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)),
                    today.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY))
            );
            case "MONTH" -> new DateRange(today.withDayOfMonth(1), today.withDayOfMonth(today.lengthOfMonth()));
            case "YEAR" -> new DateRange(today.withDayOfYear(1), today.withDayOfYear(today.lengthOfYear()));
            case "ALL" -> null;
            default -> new DateRange(today, today);
        };
    }

    private record DateRange(LocalDate start, LocalDate end) {}
}
