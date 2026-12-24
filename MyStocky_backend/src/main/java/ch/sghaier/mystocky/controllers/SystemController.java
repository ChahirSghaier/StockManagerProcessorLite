package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.system.SystemHealthResponse;
import ch.sghaier.mystocky.services.SystemHealthService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/system")
@RequiredArgsConstructor
public class SystemController {

    private final SystemHealthService systemHealthService;

    @GetMapping("/health")
    @Intent(IntentType.SYSTEM)
    public ResponseEntity<SystemHealthResponse> health() {
        return ResponseEntity.ok(systemHealthService.getHealth());
    }
}
