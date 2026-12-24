package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.PromotionDefinitionJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaPromotionDefinitionRepository;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.promotion.PromotionResponse;
import ch.sghaier.mystocky.mappers.PromotionMapper;
import java.time.LocalDateTime;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class PromotionService {

    private final JpaPromotionDefinitionRepository repo;
    private final PromotionMapper promotionMapper;

    public PagedResponse<PromotionResponse> listAllPaged(Pageable pageable) {
        return PagedResponse.from(repo.findAll(pageable).map(promotionMapper::toResponse));
    }

    public Optional<PromotionDefinitionJpa> getById(Long id) {
        return repo.findById(id);
    }

    public PromotionDefinitionJpa create(PromotionDefinitionJpa promo) {
        promo.setId(null);
        promo.setActive(promo.getActive() != null ? promo.getActive() : true);
        promo.setPriority(promo.getPriority() != null ? promo.getPriority() : 35);
        LocalDateTime now = LocalDateTime.now();
        promo.setCreatedAt(now);
        promo.setUpdatedAt(now);
        return repo.save(promo);
    }

    public PromotionDefinitionJpa update(Long id, PromotionDefinitionJpa update) {
        PromotionDefinitionJpa existing = repo.findById(id)
                .orElseThrow(() -> new RuntimeException("Promotion not found: " + id));
        existing.setName(update.getName());
        existing.setDescription(update.getDescription());
        existing.setActive(update.getActive());
        existing.setPriority(update.getPriority());
        existing.setConditionType(update.getConditionType());
        existing.setConditionConfig(update.getConditionConfig());
        existing.setEligibleSegments(update.getEligibleSegments());
        existing.setEligibleLoyaltyLevels(update.getEligibleLoyaltyLevels());
        existing.setEffectType(update.getEffectType());
        existing.setEffectConfig(update.getEffectConfig());
        existing.setStartDate(update.getStartDate());
        existing.setEndDate(update.getEndDate());
        existing.setUpdatedAt(LocalDateTime.now());
        return repo.save(existing);
    }

    public void delete(Long id) {
        repo.deleteById(id);
    }
}
