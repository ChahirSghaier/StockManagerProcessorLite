package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.rule.ClientProfile;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("DefaultClientProfileResolver — Profils clients")
class ClientProfileResolverTest {

    private DefaultClientProfileResolver resolver;

    @BeforeEach
    void setUp() {
        resolver = new DefaultClientProfileResolver();
    }

    @Test
    @DisplayName("clientId connu → retourne profile sans restrictions")
    void knownClient() {
        ClientProfile profile = resolver.resolve("CL-001");
        assertNotNull(profile);
        assertEquals("CL-001", profile.clientId());
        assertNull(profile.restrictedUnits());
        assertNull(profile.defaultUnit());
        assertFalse(profile.lockedUnit());
    }

    @Test
    @DisplayName("clientId null → retourne null")
    void nullClient() {
        assertNull(resolver.resolve(null));
    }

    @Test
    @DisplayName("clientId vide → retourne null")
    void blankClient() {
        assertNull(resolver.resolve("  "));
    }
}
