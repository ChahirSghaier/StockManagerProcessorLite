package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.audit.AuditLogResponse;
import ch.sghaier.mystocky.export.dto.AuditSearchCriteria;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.AuditQueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/audits")
@RequiredArgsConstructor
public class AuditController {

    private final AuditQueryService auditQueryService;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<AuditLogResponse>> listAudits(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateDebut,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFin,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String userId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize,
            @RequestParam(defaultValue = "200") Integer limit
    ) {
        ensureAdmin();

        AuditSearchCriteria criteria = AuditSearchCriteria.builder()
                .dateDebut(dateDebut)
                .dateFin(dateFin)
                .action(action)
                .entityType(entityType)
                .userId(userId)
                .status(status)
                .q(q)
                .page(page)
                .pageSize(pageSize)
                .limit(limit)
                .build();

        PagedResponse<AuditLogResponse> response = auditQueryService.searchPage(criteria);
        return ResponseEntity.ok(response);
    }

    private void ensureAdmin() {
        if (!currentUserProvider.hasRole("ADMIN")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acces reserve aux administrateurs");
        }
    }
}
