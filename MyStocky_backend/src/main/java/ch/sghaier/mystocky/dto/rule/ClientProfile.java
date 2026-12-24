package ch.sghaier.mystocky.dto.rule;

import java.util.List;

public record ClientProfile(
    String clientId,
    List<String> restrictedUnits,
    String defaultUnit,
    boolean lockedUnit
) {
    public static ClientProfile unrestricted(String clientId) {
        return new ClientProfile(clientId, null, null, false);
    }
}
