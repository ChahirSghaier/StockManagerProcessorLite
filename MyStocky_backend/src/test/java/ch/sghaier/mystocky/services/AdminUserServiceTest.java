package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.dto.admin.AdminUserResponse;
import ch.sghaier.mystocky.dto.admin.AdminUserUpsertRequest;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminUserServiceTest {

    @Mock
    private JpaUserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private AuditService auditService;

    @Mock
    private AgentDailySessionService dailySessionService;

    @InjectMocks
    private AdminUserService service;

    @Test
    void updateStatusShouldSuspendAgentAndMarkDailySessionAsSuspended() {
        UserJpa agent = new UserJpa();
        agent.setId("agent-1");
        agent.setUsername("ahmed");
        agent.setNom("Ahmed");
        agent.setEmail("ahmed@smp.local");
        agent.setRole("AGENT");
        agent.setActif(true);
        agent.setAccountStatus("ACTIVE");

        when(userRepository.findById("agent-1")).thenReturn(Optional.of(agent));
        when(userRepository.save(any(UserJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AdminUserResponse response = service.updateStatus("agent-1", "suspended", null, "admin-1");

        assertEquals("suspended", response.getStatus());
        assertEquals("SUSPENDED", agent.getAccountStatus());
        assertFalse(Boolean.TRUE.equals(agent.getActif()));
        verify(dailySessionService).markAdministrativePresence(
                eq("agent-1"),
                eq("Ahmed"),
                eq("SUSPENDED"),
                eq("Action admin par admin-1")
        );
    }

    @Test
    void createUserShouldRejectRetiredRole() {
        when(userRepository.findByUsername("legacy-cashier")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("legacy@example.test")).thenReturn(Optional.empty());
        AdminUserUpsertRequest request = AdminUserUpsertRequest.builder()
                .username("legacy-cashier")
                .email("legacy@example.test")
                .fullName("Legacy User")
                .password("valid-password")
                .role("CAISSIER")
                .status("active")
                .build();

        assertThrows(IllegalArgumentException.class, () -> service.createUser(request, "admin-1"));
    }

    @Test
    void updateShouldPreserveExistingRetiredRoleUnlessExplicitlyReclassified() {
        UserJpa legacyUser = new UserJpa();
        legacyUser.setId("legacy-1");
        legacyUser.setUsername("legacy-cashier");
        legacyUser.setEmail("legacy@example.test");
        legacyUser.setNom("Legacy User");
        legacyUser.setRole("CAISSIER");
        legacyUser.setActif(true);
        legacyUser.setAccountStatus("ACTIVE");
        when(userRepository.findById("legacy-1")).thenReturn(Optional.of(legacyUser));
        when(userRepository.findByUsername("legacy-cashier")).thenReturn(Optional.of(legacyUser));
        when(userRepository.findByEmail("legacy@example.test")).thenReturn(Optional.of(legacyUser));
        when(userRepository.save(any(UserJpa.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AdminUserUpsertRequest preserveRequest = AdminUserUpsertRequest.builder()
                .username("legacy-cashier")
                .email("legacy@example.test")
                .fullName("Legacy User Updated")
                .role("CAISSIER")
                .status("active")
                .build();
        service.updateUser("legacy-1", preserveRequest, "admin-1");
        assertEquals("CAISSIER", legacyUser.getRole());

        AdminUserUpsertRequest reclassifyRequest = AdminUserUpsertRequest.builder()
                .username("legacy-cashier")
                .email("legacy@example.test")
                .fullName("Legacy User Updated")
                .role("AGENT")
                .status("active")
                .build();
        service.updateUser("legacy-1", reclassifyRequest, "admin-1");
        assertEquals("AGENT", legacyUser.getRole());
    }
}
