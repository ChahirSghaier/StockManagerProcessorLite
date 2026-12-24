package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.config.UiConfigRequest;
import ch.sghaier.mystocky.dto.config.UiConfigResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.UiConfigService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class UiConfigController {

    private final UiConfigService uiConfigService;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping("/api/config/ui")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<UiConfigResponse> getPublicConfig() {
        return ResponseEntity.ok(uiConfigService.getPublicConfig());
    }

    @GetMapping("/api/admin/config/ui")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<UiConfigResponse> getAdminConfig() {
        return ResponseEntity.ok(uiConfigService.getAdminConfig());
    }

    @PutMapping("/api/admin/config/ui")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<UiConfigResponse> updateAdminConfig(@RequestBody UiConfigRequest request) {
        String userId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(uiConfigService.update(request, userId));
    }
}
