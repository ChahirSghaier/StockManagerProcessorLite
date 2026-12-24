package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.dto.produit.LocationTreeResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class LocationTreeService {

    private final JpaStockLocationRepository stockLocationRepository;

    @Transactional(readOnly = true)
    public List<LocationTreeResponse> getTree(String locationCode) {
        List<StockLocationJpa> allActive = stockLocationRepository.findAllActiveOrdered();

        Map<String, List<StockLocationJpa>> childrenByParentId = allActive.stream()
                .filter(loc -> loc.getParent() != null && loc.getParent().getId() != null)
                .collect(Collectors.groupingBy(loc -> loc.getParent().getId()));

        return allActive.stream()
                .filter(loc -> loc.getParent() == null)
                .sorted(Comparator.comparingInt(loc -> loc.getDisplayOrder() != null ? loc.getDisplayOrder() : 0))
                .map(root -> buildNode(root, childrenByParentId))
                .toList();
    }

    private LocationTreeResponse buildNode(StockLocationJpa loc, Map<String, List<StockLocationJpa>> childrenByParentId) {
        List<StockLocationJpa> childEntities = childrenByParentId.getOrDefault(loc.getId(), List.of());

        List<LocationTreeResponse> children = childEntities.stream()
                .sorted(Comparator.comparingInt(c -> c.getDisplayOrder() != null ? c.getDisplayOrder() : 0))
                .map(child -> buildNode(child, childrenByParentId))
                .toList();

        return LocationTreeResponse.builder()
                .id(loc.getId())
                .code(loc.getCode())
                .label(loc.getLabel() != null ? loc.getLabel() : loc.getCode())
                .type(loc.getType() != null ? loc.getType().name() : "CUSTOM")
                .kind(loc.getKind() != null ? loc.getKind().name() : null)
                .active(Boolean.TRUE.equals(loc.getActive()))
                .displayOrder(loc.getDisplayOrder() != null ? loc.getDisplayOrder() : 0)
                .children(children)
                .build();
    }
}
