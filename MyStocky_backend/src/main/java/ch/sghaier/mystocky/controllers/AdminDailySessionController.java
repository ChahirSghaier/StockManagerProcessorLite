package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionDetailResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionEventResponse;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionResponse;
import ch.sghaier.mystocky.dto.pos.AgentPresenceSummaryResponse;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/admin/daily-sessions")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminDailySessionController {

    private final AgentDailySessionService sessionService;

    /** Résumé de présence agents du jour — KPI Dashboard Admin */
    @GetMapping("/presence-summary")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<AgentPresenceSummaryResponse> getPresenceSummary(
            @RequestParam(required = false) LocalDate date
    ) {
        return ResponseEntity.ok(sessionService.getPresenceSummary(date));
    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<AgentDailySessionResponse>> getAllSessions(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String agentId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String presenceStatus,
            @RequestParam(defaultValue = "TODAY") String period,
            @RequestParam(required = false) LocalDate dateFrom,
            @RequestParam(required = false) LocalDate dateTo
    ) {
        return ResponseEntity.ok(sessionService.searchSessions(agentId, status, presenceStatus, period, dateFrom, dateTo, page, size));
    }

    @GetMapping("/agent/{agentId}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Page<AgentDailySessionResponse>> getAgentHistory(
            @PathVariable String agentId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        return ResponseEntity.ok(sessionService.getHistory(agentId, page, size));
    }

    @GetMapping("/{sessionId}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<AgentDailySessionDetailResponse> getSessionDetail(
            @PathVariable String sessionId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        return ResponseEntity.ok(sessionService.getSessionDetail(sessionId, page, size));
    }

    @GetMapping("/{sessionId}/activity")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<AgentDailySessionEventResponse>> getSessionActivity(
            @PathVariable String sessionId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(sessionService.getSessionActivity(sessionId, page, size));
    }
}
