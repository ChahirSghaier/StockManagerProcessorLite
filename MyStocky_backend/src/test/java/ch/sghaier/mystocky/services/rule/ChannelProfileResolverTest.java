package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.ChannelProfile;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("ChannelProfileResolver — Profils par canal")
class ChannelProfileResolverTest {

    private final ChannelProfileResolver resolver = new ChannelProfileResolver();

    @Test
    @DisplayName("POS → changement d'unité autorisé, aucun allowedUnits supplémentaire")
    void posProfile() {
        ChannelProfile profile = resolver.resolve("POS");
        assertEquals("POS", profile.name());
        assertFalse(profile.lockedUnit());
    }

    @Test
    @DisplayName("WEB → lockedUnit false, aucun allowedUnits")
    void webProfile() {
        ChannelProfile profile = resolver.resolve("WEB");
        assertEquals("WEB", profile.name());
        assertFalse(profile.lockedUnit());
    }

    @Test
    @DisplayName("AGENT → lockedUnit false")
    void agentProfile() {
        ChannelProfile profile = resolver.resolve("AGENT");
        assertEquals("AGENT", profile.name());
        assertFalse(profile.lockedUnit());
    }

    @Test
    @DisplayName("null → fallback WEB")
    void nullFallback() {
        ChannelProfile profile = resolver.resolve(null);
        assertEquals("WEB", profile.name());
    }

    @Test
    @DisplayName("vide → fallback WEB")
    void blankFallback() {
        ChannelProfile profile = resolver.resolve("  ");
        assertEquals("WEB", profile.name());
    }

    @Test
    @DisplayName("inconnu → fallback WEB")
    void unknownFallback() {
        ChannelProfile profile = resolver.resolve("B2B");
        assertEquals("WEB", profile.name());
    }

    @Test
    @DisplayName("insensible a la casse")
    void caseInsensitive() {
        assertEquals("POS", resolver.resolve("pos").name());
        assertEquals("WEB", resolver.resolve("web").name());
        assertEquals("POS", resolver.resolve("Pos").name());
    }
}
