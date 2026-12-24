package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.exception.DomainException;

public final class LocationCodePolicy {

    public static final String MAGASIN = "MAGASIN";
    public static final String RESERVE = "RESERVE";
    public static final String VEHICULE = "VEHICULE";

    private LocationCodePolicy() {}

    public static void validateCodeForType(String code, LocationType type) {
        if (code == null || code.isBlank()) {
            throw new DomainException("Le code emplacement ne peut pas être vide");
        }
        switch (type) {
            case STORE -> {
                if (!MAGASIN.equals(code)) {
                    throw new DomainException(
                            "Un emplacement de type STORE doit avoir le code '" + MAGASIN
                            + "' (reçu: '" + code + "')");
                }
            }
            case RESERVE -> {
                if (!RESERVE.equals(code)) {
                    throw new DomainException(
                            "Un emplacement de type RESERVE doit avoir le code '" + RESERVE
                            + "' (reçu: '" + code + "')");
                }
            }
            case VEHICLE -> {
                if (!VEHICULE.equals(code)) {
                    throw new DomainException(
                            "Un emplacement de type VEHICLE doit avoir le code '" + VEHICULE
                            + "' (reçu: '" + code + "')");
                }
            }
            default -> {
            }
        }
    }

    public static void validateCodeNotSystemReserved(String code) {
        if (code == null) return;
        if (MAGASIN.equals(code) || RESERVE.equals(code) || VEHICULE.equals(code)) {
            throw new DomainException("Le code '" + code + "' est réservé au système et ne peut pas être utilisé pour un emplacement CUSTOM");
        }
    }
}
