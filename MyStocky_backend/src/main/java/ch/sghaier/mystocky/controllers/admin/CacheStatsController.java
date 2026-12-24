package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.services.profiling.CacheProfilingService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/cache-stats")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class CacheStatsController {

    private final CacheProfilingService profilingService;

    @GetMapping
    @Intent(IntentType.ADMIN)
    public ResponseEntity<List<CacheProfilingService.CacheStatEntry>> getCacheStats() {
        return ResponseEntity.ok(profilingService.getCacheStats());
    }

    @GetMapping("/profile")
    @Intent(IntentType.ADMIN)
    public ResponseEntity<ProfileResponse> getProfile(
            @RequestParam(name = "days", defaultValue = "90") int days
    ) {
        var stats = profilingService.getCacheStats();
        var queries = profilingService.profileQueries(days);
        boolean allHot = stats.stream().allMatch(s -> s.hitRate() > 0.9);
        return ResponseEntity.ok(new ProfileResponse(stats, queries, allHot));
    }

    public record ProfileResponse(
            List<CacheProfilingService.CacheStatEntry> caches,
            List<CacheProfilingService.QueryProfile> queryProfiles,
            boolean allCached
    ) {}
}
