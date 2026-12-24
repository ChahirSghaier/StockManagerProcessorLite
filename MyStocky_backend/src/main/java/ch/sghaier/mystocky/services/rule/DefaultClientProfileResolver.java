package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.ClientProfile;
import org.springframework.stereotype.Service;

@Service
public class DefaultClientProfileResolver implements ClientProfileResolver {

    @Override
    public ClientProfile resolve(String clientId) {
        if (clientId == null || clientId.isBlank()) {
            return null;
        }
        return ClientProfile.unrestricted(clientId);
    }
}
