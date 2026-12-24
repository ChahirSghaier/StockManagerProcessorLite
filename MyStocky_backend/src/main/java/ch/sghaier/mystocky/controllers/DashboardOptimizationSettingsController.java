package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.dashboard.OptimizationSettingsRequest;
import ch.sghaier.mystocky.dto.dashboard.OptimizationSettingsResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.DashboardOptimizationSettingsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/dashboard/optimization-settings")
@RequiredArgsConstructor
public class DashboardOptimizationSettingsController {

    private final DashboardOptimizationSettingsService settingsService;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<OptimizationSettingsResponse> getSettings() {
        return ResponseEntity.ok(settingsService.getCurrent());
    }

    @PutMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<OptimizationSettingsResponse> updateSettings(
            @RequestBody @Valid OptimizationSettingsRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(settingsService.update(request, userId));
    }
}
