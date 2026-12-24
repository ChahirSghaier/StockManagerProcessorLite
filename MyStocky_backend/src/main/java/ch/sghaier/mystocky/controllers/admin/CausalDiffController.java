package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.arbitration.CausalDiffResponse;
import ch.sghaier.mystocky.arbitration.CausalDiffService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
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
@RequestMapping("/api/admin/causal/diff")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class CausalDiffController {

    private final CausalDiffService causalDiffService;

    @GetMapping
    @Intent(IntentType.ADMIN)
    public ResponseEntity<CausalDiffResponse> diff(
            @RequestParam("from") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam("to") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to) {
        if (from.isAfter(to)) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(causalDiffService.diff(from, to));
    }
}
