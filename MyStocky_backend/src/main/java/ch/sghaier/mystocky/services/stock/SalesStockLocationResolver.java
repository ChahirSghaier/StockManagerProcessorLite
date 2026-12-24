package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.domain.location.LocationUsagePolicy;
import ch.sghaier.mystocky.dto.stock.SalesStockContextResponse;
import ch.sghaier.mystocky.exception.DomainException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class SalesStockLocationResolver {

    private final JpaStockLocationRepository stockLocationRepository;

    private static final String NO_STORAGE_AREA_MSG =
            "Aucun emplacement de vente configuré. "
            + "Veuillez créer une zone de stockage (STORAGE_AREA) active sous votre magasin.";

    // Regle de resolution E5 : tri deterministe (display_order ASC, puis id ASC), jamais l'ordre BDD.
    // Retourne toujours une feuille STORAGE_AREA, jamais un ROOT/SITE/DEPARTMENT.
    public String resolveSalesLocationCode() {
        List<StockLocationJpa> rootStores = stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE);
        for (StockLocationJpa loc : rootStores) {
            if (Boolean.TRUE.equals(loc.getActive())) {
                if (loc.getKind() == LocationKind.STORAGE_AREA) {
                    log.debug("Sales location resolved to root STORAGE_AREA={}", loc.getCode());
                    return loc.getCode();
                }
                Optional<StockLocationJpa> storageChild = resolveStorageAreaDescendant(loc.getCode());
                if (storageChild.isPresent()) {
                    log.debug("Sales location resolved to descendant STORAGE_AREA={} under root={}",
                            storageChild.get().getCode(), loc.getCode());
                    return storageChild.get().getCode();
                }
                log.error("No active STORAGE_AREA child under root={}", loc.getCode());
                throw new DomainException(NO_STORAGE_AREA_MSG);
            }
        }
        log.error("No active STORE root with STORAGE_AREA found");
        throw new DomainException(NO_STORAGE_AREA_MSG);
    }

    public SalesStockContextResponse getSalesContext() {
        List<StockLocationJpa> rootStores = stockLocationRepository.findByTypeAndParentIsNullOrdered(LocationType.STORE);
        for (StockLocationJpa loc : rootStores) {
            if (Boolean.TRUE.equals(loc.getActive())) {
                if (loc.getKind() == LocationKind.STORAGE_AREA) {
                    return SalesStockContextResponse.builder()
                            .locationId(loc.getId())
                            .locationCode(loc.getCode())
                            .label(loc.getLabel())
                            .build();
                }
                Optional<StockLocationJpa> storageChild = resolveStorageAreaDescendant(loc.getCode());
                if (storageChild.isPresent()) {
                    StockLocationJpa child = storageChild.get();
                    return SalesStockContextResponse.builder()
                            .locationId(child.getId())
                            .locationCode(child.getCode())
                            .label(child.getLabel())
                            .build();
                }
            }
        }
        log.error("getSalesContext: No active STORE root with STORAGE_AREA found");
        throw new DomainException(NO_STORAGE_AREA_MSG);
    }

    // E5 : parmi les descendants actifs, retourner le premier STORAGE_AREA
    // en respectant l'ordre deterministe (display_order ASC, puis id ASC).
    // La recherche est recursive : compatible avec N niveaux de profondeur.
    private Optional<StockLocationJpa> resolveStorageAreaDescendant(String parentCode) {
        List<StockLocationJpa> children = stockLocationRepository.findByParent_Code(parentCode);
        List<StockLocationJpa> sorted = children.stream()
                .filter(c -> Boolean.TRUE.equals(c.getActive()))
                .sorted(Comparator
                        .comparing((StockLocationJpa c) -> c.getDisplayOrder() == null ? Integer.MAX_VALUE : c.getDisplayOrder())
                        .thenComparing(StockLocationJpa::getId))
                .toList();
        for (StockLocationJpa child : sorted) {
            if (child.getKind() == LocationKind.STORAGE_AREA) {
                return Optional.of(child);
            }
            Optional<StockLocationJpa> deep = resolveStorageAreaDescendant(child.getCode());
            if (deep.isPresent()) {
                return deep;
            }
        }
        return Optional.empty();
    }

    // Résout une localisation donnée vers un STORAGE_AREA actif.
    // Si la localisation est déjà un STORAGE_AREA actif, la retourne telle quelle.
    // Sinon, cherche récursivement parmi les descendants.
    public String resolveToStorageArea(String locationCode) {
        if (locationCode == null || locationCode.isBlank()) {
            throw new DomainException("Emplacement de vente obligatoire pour la sortie de stock");
        }
        StockLocationJpa location = stockLocationRepository.findByCode(locationCode)
                .orElseThrow(() -> new DomainException("Emplacement de vente inconnu : " + locationCode));
        LocationUsagePolicy.validateForMovement(location, ch.sghaier.mystocky.domain.location.MovementContext.EXIT);
        return location.getCode();
    }
}
