package ch.sghaier.mystocky.arbitration;

import ch.sghaier.mystocky.domain.entity.CausalEdgeJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCausalEdgeRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class CausalEdgeEmitter {

    private final JpaCausalEdgeRepository causalEdgeRepository;

    public CausalEdgeJpa emitCompensates(String fromMovementId, String toMovementId) {
        return createEdge(fromMovementId, toMovementId, "COMPENSATES");
    }

    public CausalEdgeJpa emitOverrules(String fromIntentId, String toIntentId) {
        return createEdge(fromIntentId, toIntentId, "OVERRULES");
    }

    public List<CausalEdgeJpa> emitAllCompensates(List<String> fromMovementIds, String toMovementId) {
        return fromMovementIds.stream()
                .map(from -> emitCompensates(from, toMovementId))
                .toList();
    }

    private CausalEdgeJpa createEdge(String fromId, String toId, String relationshipType) {
        if (causalEdgeRepository.findByFromMovementIdOrToMovementId(fromId, toId).stream()
                .anyMatch(e -> e.getRelationshipType().equals(relationshipType)
                        && e.getFromMovementId().equals(fromId)
                        && e.getToMovementId().equals(toId))) {
            log.debug("Edge already exists: {} -> {} type={}", fromId, toId, relationshipType);
            return null;
        }
        CausalEdgeJpa edge = new CausalEdgeJpa();
        edge.setId(UUID.randomUUID().toString());
        edge.setFromMovementId(fromId);
        edge.setToMovementId(toId);
        edge.setRelationshipType(relationshipType);
        edge.setRecordedAt(LocalDateTime.now());
        CausalEdgeJpa saved = causalEdgeRepository.save(edge);
        log.info("Emitted {} edge: {} -> {}", relationshipType, fromId, toId);
        return saved;
    }
}
