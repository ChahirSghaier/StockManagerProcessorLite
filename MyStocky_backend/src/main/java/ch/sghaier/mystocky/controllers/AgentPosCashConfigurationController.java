package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.pos.PosCashConfigurationResponse;
import ch.sghaier.mystocky.services.pos.PosCashConfigurationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/agent/pos/cash-config")
@RequiredArgsConstructor
public class AgentPosCashConfigurationController {
    private final PosCashConfigurationService service;

    @GetMapping
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<PosCashConfigurationResponse> getConfig() {
        return ResponseEntity.ok(service.getCurrent());
    }
}
