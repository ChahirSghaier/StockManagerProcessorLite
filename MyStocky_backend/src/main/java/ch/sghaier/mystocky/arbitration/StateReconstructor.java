package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class StateReconstructor {

    private final JpaStockMovementRepository stockMovementRepository;
    private final JpaCausalEdgeRepository causalEdgeRepository;

    public Map<String, Double> reconstructAt(LocalDateTime pointInTime) {
        Map<String, Double> state = new LinkedHashMap<>();
        List<StockMovementJpa> all = stockMovementRepository.findAll();
        for (StockMovementJpa mv : all) {
            if (mv.getTimestamp() != null && !mv.getTimestamp().isAfter(pointInTime)) {
                String pid = mv.getProductId();
                state.merge(pid, mv.getQuantite(), Double::sum);
            }
        }
        return state;
    }

    public Map<String, Double> reconstructForProduct(String productId, LocalDateTime pointInTime) {
        Map<String, Double> state = new LinkedHashMap<>();
        List<StockMovementJpa> all = stockMovementRepository.findAll();
        for (StockMovementJpa mv : all) {
            if (productId.equals(mv.getProductId())
                    && mv.getTimestamp() != null
                    && !mv.getTimestamp().isAfter(pointInTime)) {
                state.merge(productId, mv.getQuantite(), Double::sum);
            }
        }
        return state;
    }

    public List<CausalExplanationEntry> buildExplanation(LocalDateTime from, LocalDateTime to) {
        List<StockMovementJpa> all = stockMovementRepository.findAll();
        List<StockMovementJpa> movements = all.stream()
                .filter(m -> m.getTimestamp() != null
                        && !m.getTimestamp().isBefore(from)
                        && !m.getTimestamp().isAfter(to))
                .toList();
        List<CausalEdgeJpa> allEdges = causalEdgeRepository.findAll();
        List<CausalEdgeJpa> compensatesEdges = allEdges.stream()
                .filter(e -> "COMPENSATES".equals(e.getRelationshipType()))
                .toList();

        List<CausalExplanationEntry> explanation = new ArrayList<>();
        for (StockMovementJpa mv : movements) {
            String compensatedId = findCompensatedTarget(mv.getId(), compensatesEdges);
            explanation.add(new CausalExplanationEntry(
                    mv.getProductId(),
                    mv.getOriginType(),
                    mv.getType(),
                    mv.getQuantite(),
                    compensatedId != null ? "COMPENSATES" : null,
                    compensatedId
            ));
        }
        return explanation;
    }

    public String buildFormula(List<CausalExplanationEntry> explanation) {
        return explanation.stream()
                .map(e -> {
                    String sign = e.effect() >= 0 ? "+" : "";
                    return sign + e.effect();
                })
                .collect(Collectors.joining(" "));
    }

    private String findCompensatedTarget(String movementId, List<CausalEdgeJpa> compensatesEdges) {
        return compensatesEdges.stream()
                .filter(e -> movementId.equals(e.getFromMovementId()))
                .map(CausalEdgeJpa::getToMovementId)
                .findFirst()
                .orElse(null);
    }

    public record CausalExplanationEntry(
            String productId,
            String originType,
            String movementType,
            double effect,
            String edgeType,
            String compensatesMovementId
    ) {}
}
