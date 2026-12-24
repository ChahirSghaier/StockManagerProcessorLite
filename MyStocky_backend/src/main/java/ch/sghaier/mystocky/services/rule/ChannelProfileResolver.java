package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.ChannelProfile;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
public class ChannelProfileResolver {

    private static final Map<String, ChannelProfile> PROFILES = Map.of(
        "POS", ChannelProfile.POS,
        "WEB", ChannelProfile.WEB,
        "AGENT", ChannelProfile.AGENT
    );

    public ChannelProfile resolve(String channel) {
        if (channel == null || channel.isBlank()) {
            return ChannelProfile.WEB;
        }
        return PROFILES.getOrDefault(channel.toUpperCase().trim(), ChannelProfile.WEB);
    }
}
