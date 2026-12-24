package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.pos.PosCashConfigurationRequest;
import ch.sghaier.mystocky.dto.pos.PosCashConfigurationResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.pos.PosCashConfigurationService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/pos/cash-config")
@RequiredArgsConstructor
public class AdminPosCashConfigurationController {
    private final PosCashConfigurationService service;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<PosCashConfigurationResponse> getConfig() {
        return ResponseEntity.ok(service.getCurrent());
    }

    @PutMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<PosCashConfigurationResponse> updateConfig(
            @RequestBody @Valid PosCashConfigurationRequest request
    ) {
        return ResponseEntity.ok(service.update(request, currentUserProvider.getCurrentUserId()));
    }
}
