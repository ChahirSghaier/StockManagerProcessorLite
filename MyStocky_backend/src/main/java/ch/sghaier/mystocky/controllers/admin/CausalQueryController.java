package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.arbitration.CausalQueryService;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.EffectAtResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.TracePathResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhatCausedResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhyResponse;
import ch.sghaier.mystocky.dto.causalquery.CausalQueryResponses.WhoOverruledResponse;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/causal/query")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class CausalQueryController {

    private final CausalQueryService causalQueryService;

    @GetMapping("/why")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<WhyResponse> why(
            @RequestParam(value = "productId", required = false) String productId,
            @RequestParam("from") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam("to") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to) {
        if (from.isAfter(to)) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(causalQueryService.why(productId, from, to));
    }

    @GetMapping("/what-caused")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<WhatCausedResponse> whatCaused(
            @RequestParam("productId") String productId,
            @RequestParam(value = "direction", defaultValue = "DECREASE") String direction,
            @RequestParam("at") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime atTime) {
        return ResponseEntity.ok(causalQueryService.whatCaused(productId, direction, atTime));
    }

    @GetMapping("/who-overruled")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<WhoOverruledResponse> whoOverruled(
            @RequestParam("intentId") String intentId) {
        return ResponseEntity.ok(causalQueryService.whoOverruled(intentId));
    }

    @GetMapping("/trace-path")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<TracePathResponse> tracePath(
            @RequestParam("id") String id,
            @RequestParam(value = "type", defaultValue = "INTENT") String type,
            @RequestParam(value = "maxDepth", defaultValue = "5") int maxDepth) {
        return ResponseEntity.ok(causalQueryService.tracePath(id, type, maxDepth));
    }

    @GetMapping("/effect-at")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<EffectAtResponse> effectAt(
            @RequestParam("productId") String productId,
            @RequestParam("at") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime atTime) {
        return ResponseEntity.ok(causalQueryService.effectAt(productId, atTime));
    }
}
