package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.ClientProfile;

public interface ClientProfileResolver {
    ClientProfile resolve(String clientId);
}
