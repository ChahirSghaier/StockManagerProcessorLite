package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.facture.FactureService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/agent/factures")
@RequiredArgsConstructor
public class AgentFactureController {

    private final FactureService factureService;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<FactureResponse>> listerMesFactures(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(required = false) String statut,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String nature,
            @RequestParam(required = false) String search
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(
                factureService.listerFacturesPourAgent(userId, page, pageSize, statut, type, nature, null, null, null, search)
        );
    }
}

