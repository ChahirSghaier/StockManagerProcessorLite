package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionRequest;
import ch.sghaier.mystocky.dto.pos.AgentDailySessionResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/agent/daily-sessions")
@RequiredArgsConstructor
public class AgentDailySessionController {

    private final AgentDailySessionService sessionService;
    private final CurrentUserProvider currentUserProvider;

    /** Ouvre la session journalière de l'agent connecté (idempotent) */
    @PostMapping("/open")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<AgentDailySessionResponse> openSession(
            @RequestBody(required = false) AgentDailySessionRequest request) {
        String userId = currentUserProvider.getCurrentUserId();
        String userName = currentUserProvider.getCurrentUsername();
        AgentDailySessionResponse response = sessionService.openSession(userId, userName, null, request);
        return ResponseEntity.ok(response);
    }

    /** Ferme la session journalière de l'agent connecté */
    @PostMapping("/close")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<AgentDailySessionResponse> closeSession(
            @RequestBody(required = false) AgentDailySessionRequest request) {
        String userId = currentUserProvider.getCurrentUserId();
        AgentDailySessionResponse response = sessionService.closeSession(userId, request);
        return ResponseEntity.ok(response);
    }

    /** Retourne la session ouverte du jour, ou 204 si aucune */
    @GetMapping("/current")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<AgentDailySessionResponse> getCurrentSession() {
        String userId = currentUserProvider.getCurrentUserId();
        AgentDailySessionResponse response = sessionService.getCurrentSession(userId);
        return response == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(response);
    }

    /** Historique des sessions de l'agent connecté */
    @GetMapping("/history")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Page<AgentDailySessionResponse>> getHistory(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        String userId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(sessionService.getHistory(userId, page, size));
    }
}
