package ch.sghaier.mystocky.services.produit;

import ch.sghaier.mystocky.entities.stock.StockInfo;
import ch.sghaier.mystocky.domain.location.LocationFactory;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.events.LocationArchivedEvent;
import ch.sghaier.mystocky.events.LocationCreatedEvent;
import ch.sghaier.mystocky.events.LocationUpdatedEvent;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.services.stock.LocationCodePolicy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Slf4j
public class DefaultLocationResolver {

    private final JpaStockLocationRepository stockLocationRepository;
    private final LocationFactory locationFactory;

    private volatile String cachedDefaultCode;
    private volatile Instant cacheExpiration;

    private static final int CACHE_TTL_MINUTES = 15;

    private static final String NO_STORAGE_AREA_MSG =
            "Aucun emplacement de stock par defaut configure. "
            + "Veuillez creer une zone de stockage (STORAGE_AREA) active sous votre magasin.";

    @Transactional
    public String getDefaultLocationCode() {
        if (cachedDefaultCode != null && cacheExpiration != null && Instant.now().isBefore(cacheExpiration)) {
            return cachedDefaultCode;
        }
        String code = resolveDefaultStoreCode();
        StockLocationSupport.setDefaultFallback(code);
        this.cachedDefaultCode = code;
        this.cacheExpiration = Instant.now().plus(CACHE_TTL_MINUTES, ChronoUnit.MINUTES);
        log.info("Default location code = {} (expires {})", code, this.cacheExpiration);
        return code;
    }

    public String resolveLocation(String explicit, StockInfo stock) {
        if (explicit != null && !explicit.isBlank()) {
            return explicit.trim().toUpperCase();
        }
        if (stock != null && stock.getLocalisation() != null && !stock.getLocalisation().isBlank()) {
            return stock.getLocalisation().trim().toUpperCase();
        }
        return getDefaultLocationCode();
    }

    @EventListener
    public void onLocationCreated(LocationCreatedEvent event) {
        invalidateCache("creation de " + event.locationCode());
    }

    @EventListener
    public void onLocationArchived(LocationArchivedEvent event) {
        invalidateCache("archivage de " + event.locationCode());
    }

    @EventListener
    public void onLocationUpdated(LocationUpdatedEvent event) {
        if (Boolean.TRUE.equals(event.wasActiveChanged())) {
            invalidateCache("changement d'activation de " + event.locationCode());
        }
    }

    private void invalidateCache(String reason) {
        String oldCode = this.cachedDefaultCode;
        this.cachedDefaultCode = null;
        this.cacheExpiration = null;
        if (oldCode != null) {
            log.warn("Cache emplacement par defaut invalide ({}) : {} -> reinitialisation au prochain appel", reason, oldCode);
        }
    }

    /**
     * Résolution déterministe (règle E5) : retourne toujours un STORAGE_AREA actif.
     * Jamais un ROOT, DEPARTMENT ou STORE root.
     *
     * Ordre de résolution :
     * 1. Parcourir les STORE roots actifs (tri deterministe E5)
     * 2. Pour chaque STORE : si STORAGE_AREA → retourner
     * 3. Sinon : cherche récursivement un descendant STORAGE_AREA
     * 4. Si aucun trouvé : DomainException
     */
    private String resolveDefaultStoreCode() {
        List<StockLocationJpa> rootStores = stockLocationRepository.findActiveByTypeOrdered(LocationType.STORE);
        for (StockLocationJpa loc : rootStores) {
            if (Boolean.TRUE.equals(loc.getActive())) {
                if (loc.getKind() == LocationKind.STORAGE_AREA) {
                    log.debug("Default location resolved to root STORAGE_AREA={}", loc.getCode());
                    return loc.getCode();
                }
                Optional<StockLocationJpa> storageChild = resolveStorageAreaDescendant(loc.getCode());
                if (storageChild.isPresent()) {
                    log.debug("Default location resolved to descendant STORAGE_AREA={} under root={}",
                            storageChild.get().getCode(), loc.getCode());
                    return storageChild.get().getCode();
                }
                log.warn("No active STORAGE_AREA child under root={}", loc.getCode());
            }
        }
        log.error("No active STORE root with STORAGE_AREA found");
        throw new DomainException(NO_STORAGE_AREA_MSG);
    }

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
}
