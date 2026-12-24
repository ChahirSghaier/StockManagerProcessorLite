package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.seeders.CategorieSeeder;
import ch.sghaier.mystocky.seeders.ProduitSeeder;
import ch.sghaier.mystocky.services.ICategorieService;
import ch.sghaier.mystocky.services.IProduitService;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Admin-only helpers to (re)seed demo data in a running environment.
 * Protected by SecurityConfig (/api/admin/** requires ADMIN).
 */
@RestController
@ConditionalOnProperty(name = "mystocky.seed.demo-data", havingValue = "true")
@RequestMapping("/api/admin/seed")
@RequiredArgsConstructor
public class AdminSeedController {

    private final CategorieSeeder categorieSeeder;
    private final ProduitSeeder produitSeeder;
    private final ICategorieService categorieService;
    private final IProduitService produitService;

    @GetMapping("/status")
    @Intent(IntentType.SYSTEM)
    public ResponseEntity<Map<String, Object>> status() {
        return ResponseEntity.ok(buildStatus("status"));
    }

    @PostMapping("/demo")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Map<String, Object>> seedDemo() throws Exception {
        // Idempotent: seeders skip existing data.
        categorieSeeder.run();
        produitSeeder.run();
        return ResponseEntity.ok(buildStatus("seeded"));
    }

    private Map<String, Object> buildStatus(String mode) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("mode", mode);
        payload.put("categoriesCount", categorieService.countCategories());
        payload.put("produitsCount", produitService.countProduits());
        return payload;
    }
}

