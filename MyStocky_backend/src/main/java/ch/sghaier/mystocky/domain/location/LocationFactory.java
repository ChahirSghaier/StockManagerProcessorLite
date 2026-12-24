package ch.sghaier.mystocky.domain.location;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.exception.DomainException;
import ch.sghaier.mystocky.services.stock.LocationCodePolicy;
import ch.sghaier.mystocky.services.stock.LocationHierarchyPolicy;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LocationFactory {

    /**
     * Profondeur maximale autorisée dans la hiérarchie d'emplacements.
     * Level 1 = SITE, Level 2 = ZONE, Level 3 = EMPLACEMENT.
     * Contrat partagé avec le frontend (MAX_LOCATION_DEPTH dans location-path.ts).
     */
    public static final int MAX_DEPTH = 3;

    private final LocationHierarchyPolicy hierarchyPolicy;

    public StockLocationJpa createSystemRoot(LocationType type, String code) {
        if (type != LocationType.STORE && type != LocationType.HOME) {
            throw new DomainException("Un emplacement système racine doit être de type STORE (Magasin) ou HOME (Domicile), type " + type + " non autorisé");
        }
        LocationCodePolicy.validateCodeForType(code, type);

        StockLocationJpa location = new StockLocationJpa();
        location.setId(UUID.randomUUID().toString());
        location.setCode(code);
        location.setLabel(labelForType(type));
        location.setType(type);
        location.setKind(LocationKind.ROOT);
        location.setActive(true);
        location.setDisplayOrder(sortOrderForType(type));
        location.setCreatedAt(LocalDateTime.now());
        location.setUpdatedAt(LocalDateTime.now());

        hierarchyPolicy.validateForCreate(location, null);
        return location;
    }

    public StockLocationJpa createChild(StockLocationJpa parent, String label, LocationKind kind) {
        if (parent == null) {
            throw new DomainException("Un emplacement enfant doit avoir un parent");
        }
        if (kind == LocationKind.ROOT) {
            throw new DomainException("Un emplacement enfant ne peut pas être de type ROOT");
        }
        if (label == null || label.isBlank()) {
            throw new DomainException("Le label est obligatoire pour un emplacement enfant");
        }

        // --- S16: Enforcement profondeur maximale ---
        int parentLevel = computeLevel(parent);
        if (parentLevel >= MAX_DEPTH) {
            throw new DomainException(
                    "Profondeur maximale atteinte (" + MAX_DEPTH + " niveaux). "
                    + "Impossible de créer un enfant sous « " + parent.getCode() + " » (niveau " + parentLevel + ")");
        }

        StockLocationJpa location = new StockLocationJpa();
        location.setId(UUID.randomUUID().toString());
        location.setCode(childCode(parent.getCode(), label));
        location.setLabel(label);
        location.setType(LocationType.CUSTOM);
        location.setKind(kind);
        location.setParent(parent);
        location.setDisplayOrder(parent.getChildren() != null ? parent.getChildren().size() : 0);
        if (parent.getChildren() != null) {
            parent.getChildren().add(location);
        }
        location.setActive(true);
        location.setCreatedAt(LocalDateTime.now());
        location.setUpdatedAt(LocalDateTime.now());

        hierarchyPolicy.validateForCreate(location, parent);
        return location;
    }

    /**
     * Calcule le niveau (1-based) d'un emplacement dans la hiérarchie.
     * ROOT/SITE = 1, ZONE = 2, EMPLACEMENT = 3.
     * Utilise une borne de sécurité pour éviter les boucles infinies.
     * 
     * IMPORTANT : Doit être appelé dans un scope @Transactional si le
     * graphe parent est chargé en lazy (FetchType.LAZY sur StockLocationJpa.parent).
     */
    public static int computeLevel(StockLocationJpa location) {
        int level = 1;
        StockLocationJpa current = location;
        int safetyGuard = MAX_DEPTH + 5; // Borne de sécurité anti-boucle
        while (current.getParent() != null && safetyGuard-- > 0) {
            level++;
            current = current.getParent();
        }
        return level;
    }

    private static String labelForType(LocationType type) {
        return switch (type) {
            case STORE -> "Magasin";
            case RESERVE -> "Réserve";
            case VEHICLE -> "Véhicule";
            case CUSTOM -> "Emplacement";
            case HOME -> "Domicile";
        };
    }

    private static int sortOrderForType(LocationType type) {
        return switch (type) {
            case STORE -> 100;
            case RESERVE -> 101;
            case VEHICLE -> 102;
            case HOME -> 103;
            case CUSTOM -> 200;
        };
    }

    public String childCode(String parentCode, String label) {
        String normalized = label.toUpperCase()
                .replaceAll("[^A-Z0-9]+", "_")
                .replaceAll("_+", "_")
                .replaceAll("^_|_$", "");
        return parentCode + "_" + (normalized.length() > 20 ? normalized.substring(0, 20) : normalized);
    }
}
