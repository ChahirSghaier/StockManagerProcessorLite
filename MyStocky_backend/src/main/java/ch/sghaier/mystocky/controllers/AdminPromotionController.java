package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.services.PromotionService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.promotion.PromotionResponse;
import ch.sghaier.mystocky.domain.entity.PromotionDefinitionJpa;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/promotions")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminPromotionController {

    private final PromotionService promotionService;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<PromotionResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize
    ) {
        return ResponseEntity.ok(promotionService.listAllPaged(
                PageRequest.of(page, pageSize, Sort.by(Sort.Direction.DESC, "id"))));
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<PromotionDefinitionJpa> get(@PathVariable Long id) {
        return promotionService.getById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<PromotionDefinitionJpa> create(@RequestBody PromotionDefinitionJpa promo) {
        return ResponseEntity.ok(promotionService.create(promo));
    }

    @PutMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<PromotionDefinitionJpa> update(@PathVariable Long id,
                                                          @RequestBody PromotionDefinitionJpa promo) {
        return ResponseEntity.ok(promotionService.update(id, promo));
    }

    @DeleteMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        promotionService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
