package ch.sghaier.mystocky.utilities;

import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;

public final class UnitResolver {

    private UnitResolver() {}

    public static UnitCode resolve(String unitCode, String unitName) {
        if (unitCode != null) {
            return UnitCode.valueOf(unitCode);
        }
        return UnitNormalizer.normalizeToCode(unitName);
    }

    public static UnitCode resolveSafe(String unitCode, String unitName) {
        try {
            return resolve(unitCode, unitName);
        } catch (Exception e) {
            return null;
        }
    }

    public static String resolveUnitKey(String unitCode, String unitName) {
        UnitCode code = resolveSafe(unitCode, unitName);
        return code != null ? code.name() : UnitNormalizer.normalize(unitName);
    }
}
