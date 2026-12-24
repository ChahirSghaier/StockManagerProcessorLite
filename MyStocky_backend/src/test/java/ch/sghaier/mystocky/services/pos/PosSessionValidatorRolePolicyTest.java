package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.security.CurrentUserProvider;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PosSessionValidatorRolePolicyTest {

    @Test
    void unknownRoleCannotUseCashPaymentFallback() {
        AgentDailySessionService sessions = mock(AgentDailySessionService.class);
        CurrentUserProvider currentUser = mock(CurrentUserProvider.class);
        when(currentUser.hasRole("ADMIN")).thenReturn(false);
        when(currentUser.hasRole("AGENT")).thenReturn(false);
        PosSessionValidator validator = new PosSessionValidator(sessions, currentUser);

        assertThrows(AccessDeniedException.class,
                () -> validator.validatePaymentAllowed("legacy-1"));
    }
}
