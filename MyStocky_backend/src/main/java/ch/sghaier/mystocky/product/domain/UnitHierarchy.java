package ch.sghaier.mystocky.product.domain;

import java.util.LinkedHashSet;
import java.util.Set;

public record UnitHierarchy(Unit baseUnit, Set<Unit> units) {
    public UnitHierarchy {
        if (baseUnit == null) {
            throw new IllegalArgumentException("Base unit is required");
        }
        LinkedHashSet<Unit> allUnits = new LinkedHashSet<>();
        if (units != null) allUnits.addAll(units);
        allUnits.add(baseUnit);
        units = Set.copyOf(allUnits);
    }

    public static UnitHierarchy from(Unit baseUnit, Packaging packaging) {
        LinkedHashSet<Unit> units = new LinkedHashSet<>();
        units.add(baseUnit);
        if (packaging != null) {
            for (PackagingRelation relation : packaging.relations()) {
                units.add(relation.parent());
                units.add(relation.child());
            }
        }
        return new UnitHierarchy(baseUnit, units);
    }
}
