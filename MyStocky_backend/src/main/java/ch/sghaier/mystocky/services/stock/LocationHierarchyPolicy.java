package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.produit.LocationPolicyResponse;
import ch.sghaier.mystocky.exception.DomainException;
import lombok.extern.slf4j.Slf4j;

import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Slf4j
@org.springframework.stereotype.Service
public class LocationHierarchyPolicy {

    /**
     * Semantic hierarchy rules (based on LocationKind):
     *
     *   ROOT          → peut contenir DEPARTMENT ou STORAGE_AREA
     *   DEPARTMENT    → peut contenir DEPARTMENT (sous-rayon) ou STORAGE_AREA
     *   STORAGE_AREA  → feuille, ne peut contenir aucun enfant
     *
     * Invariants supplémentaires :
     *   - Un ROOT ne peut jamais être enfant d'un autre emplacement
     *   - Un emplacement ne peut pas être son propre parent (anti-cycle)
     */

    /** Kinds proposables à la création d'un enfant (jamais ROOT, décidé par le système). */
    private static final List<LocationKind> CREATABLE_CHILD_KINDS = List.of(
            LocationKind.DEPARTMENT, LocationKind.STORAGE_AREA);

    /** Types de ROOT autorisés à avoir des enfants (seul le Magasin STORE). */
    private static final List<LocationType> ROOT_TYPES_ALLOWING_CHILDREN = List.of(LocationType.STORE);

    public void validateForCreate(StockLocationJpa location, StockLocationJpa parent) {
        doValidate(location, parent);
    }

    public void validateParentChange(StockLocationJpa location, StockLocationJpa newParent, StockLocationJpa oldParent) {
        doValidate(location, newParent);
    }

    /**
     * Image exposable de la policy pour le client : le frontend orchestre le formulaire
     * sans jamais dupliquer les règles (source de vérité unique).
     */
    public LocationPolicyResponse describePolicy() {
        List<String> childKinds = CREATABLE_CHILD_KINDS.stream().map(Enum::name).toList();
        return new LocationPolicyResponse(
                childKinds,
                List.of(
                        new LocationPolicyResponse.ParentKindRule(
                                LocationKind.ROOT.name(),
                                ROOT_TYPES_ALLOWING_CHILDREN.stream().map(Enum::name).toList(),
                                childKinds),
                        new LocationPolicyResponse.ParentKindRule(
                                LocationKind.DEPARTMENT.name(),
                                List.of(),
                                childKinds),
                        new LocationPolicyResponse.ParentKindRule(
                                LocationKind.STORAGE_AREA.name(),
                                List.of(),
                                List.of())));
    }

    public void validateSoft(StockLocationJpa location, StockLocationJpa parent) {
        try {
            doValidate(location, parent);
        } catch (DomainException e) {
            String parentCode = parent != null ? parent.getCode() : "null";
            log.warn("INVARIANT SOFT FAIL [{}] kind={} parentCode={} : {}",
                    location.getCode(), location.getKind(), parentCode, e.getMessage());
        }
    }

    private void doValidate(StockLocationJpa location, StockLocationJpa parent) {
        LocationKind childKind = location.getKind();

        if (parent == null) {
            // Création en tant que racine : seul ROOT est autorisé
            if (childKind != LocationKind.ROOT) {
                throw new DomainException("Un emplacement de kind " + childKind
                        + " ne peut pas être racine (code=" + location.getCode() + ")");
            }
            return;
        }

        // Un ROOT ne peut jamais être enfant
        if (childKind == LocationKind.ROOT) {
            throw new DomainException("Un emplacement ROOT ne peut pas avoir de parent (code="
                    + location.getCode() + ")");
        }

        if (Boolean.TRUE.equals(location.getActive()) && !Boolean.TRUE.equals(parent.getActive())) {
            throw new DomainException("Un emplacement actif ne peut pas dépendre d'un parent inactif : "
                    + parent.getCode());
        }

        assertNoCycle(location, parent);

        LocationKind parentKind = parent.getKind();

        switch (parentKind) {
            case ROOT -> {
                // Lot F-A: Seul MAGASIN (STORE) peut avoir des enfants (RAYON). DOMICILE (HOME) ne peut pas.
                if (!ROOT_TYPES_ALLOWING_CHILDREN.contains(parent.getType())) {
                    throw new DomainException("Seul un emplacement de type Magasin (STORE) peut avoir des enfants. "
                            + parent.getType() + " n'est pas autorisé (parent=" + parent.getCode() + ")");
                }
                if (!CREATABLE_CHILD_KINDS.contains(childKind)) {
                    throw new DomainException("Un parent de kind " + parentKind
                            + " ne peut contenir que DEPARTMENT ou STORAGE_AREA, pas " + childKind
                            + " (parent=" + parent.getCode() + ", enfant=" + location.getCode() + ")");
                }
            }
            case DEPARTMENT -> {
                // Un rayon (DEPARTMENT) peut éventuellement avoir un sous-rayon, mais il appartient hiérarchiquement à un STORE
                if (!CREATABLE_CHILD_KINDS.contains(childKind)) {
                    throw new DomainException("Un parent de kind " + parentKind
                            + " ne peut contenir que DEPARTMENT ou STORAGE_AREA, pas " + childKind
                            + " (parent=" + parent.getCode() + ", enfant=" + location.getCode() + ")");
                }
            }
            case STORAGE_AREA -> {
                // STORAGE_AREA est une feuille, aucun enfant autorisé
                throw new DomainException("Un STORAGE_AREA ne peut pas avoir d'enfants (parent="
                        + parent.getCode() + ", enfant=" + location.getCode() + ")");
            }
        }
    }

    private void assertNoCycle(StockLocationJpa location, StockLocationJpa parent) {
        Set<String> visitedIds = new HashSet<>();
        Set<StockLocationJpa> visitedWithoutId = Collections.newSetFromMap(new IdentityHashMap<>());
        StockLocationJpa current = parent;

        while (current != null) {
            boolean sameLocation = current == location
                    || (current.getId() != null && current.getId().equals(location.getId()));
            if (sameLocation) {
                throw new DomainException("Le changement de parent créerait un cycle pour l'emplacement "
                        + location.getCode());
            }

            boolean alreadyVisited = current.getId() != null
                    ? !visitedIds.add(current.getId())
                    : !visitedWithoutId.add(current);
            if (alreadyVisited) {
                throw new DomainException("La hiérarchie du parent contient déjà un cycle : " + current.getCode());
            }
            current = current.getParent();
        }
    }
}
