package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.dto.auth.LoginRequest;
import ch.sghaier.mystocky.dto.auth.TokenValidationResponse;
import ch.sghaier.mystocky.services.AdminUserService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AuthControllerRolePolicyTest {

    @Test
    void loginReturnsUnauthorizedForIncorrectPasswordWithoutIssuingJwt() {
        AdminUserService users = mock(AdminUserService.class);
        PasswordEncoder passwords = mock(PasswordEncoder.class);
        JwtTokenProvider tokens = mock(JwtTokenProvider.class);
        AuthController controller = new AuthController(users, passwords, tokens);
        UserJpa admin = new UserJpa();
        admin.setUsername("admin");
        admin.setPasswordHash("hash");
        admin.setActif(true);
        admin.setAccountStatus("ACTIVE");
        when(users.countAll()).thenReturn(1L);
        when(users.findByUsernameOrEmail("admin")).thenReturn(Optional.of(admin));
        when(passwords.matches("wrong", "hash")).thenReturn(false);

        ResponseEntity<?> response = controller.login(new LoginRequest("admin", "wrong"));

        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
        verify(tokens, never()).generateToken(org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyString());
    }

    @Test
    void loginReturnsSameUnauthorizedResponseForUnknownUser() {
        AdminUserService users = mock(AdminUserService.class);
        PasswordEncoder passwords = mock(PasswordEncoder.class);
        JwtTokenProvider tokens = mock(JwtTokenProvider.class);
        AuthController controller = new AuthController(users, passwords, tokens);
        when(users.countAll()).thenReturn(1L);
        when(users.findByUsernameOrEmail("missing")).thenReturn(Optional.empty());

        ResponseEntity<?> response = controller.login(new LoginRequest("missing", "password"));

        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
        verifyNoInteractions(passwords, tokens);
    }

    @Test
    void loginRejectsAnAccountWithRetiredRoleWithoutIssuingJwt() {
        AdminUserService users = mock(AdminUserService.class);
        PasswordEncoder passwords = mock(PasswordEncoder.class);
        JwtTokenProvider tokens = mock(JwtTokenProvider.class);
        AuthController controller = new AuthController(users, passwords, tokens);
        UserJpa legacy = new UserJpa();
        legacy.setId("legacy-1");
        legacy.setUsername("legacy");
        legacy.setNom("Legacy account");
        legacy.setRole("CAISSIER");
        legacy.setActif(true);
        legacy.setAccountStatus("ACTIVE");
        legacy.setPasswordHash("hash");
        when(users.countAll()).thenReturn(1L);
        when(users.findByUsernameOrEmail("legacy")).thenReturn(Optional.of(legacy));
        when(passwords.matches("password", "hash")).thenReturn(true);

        ResponseEntity<?> response = controller.login(new LoginRequest("legacy", "password"));

        assertEquals(HttpStatus.FORBIDDEN, response.getStatusCode());
        verifyNoInteractions(tokens);
    }

    @Test
    void tokenValidationMarksRetiredRoleTokensInvalid() {
        AdminUserService users = mock(AdminUserService.class);
        PasswordEncoder passwords = mock(PasswordEncoder.class);
        JwtTokenProvider tokens = mock(JwtTokenProvider.class);
        AuthController controller = new AuthController(users, passwords, tokens);
        when(tokens.validateToken("retired-token")).thenReturn(true);
        when(tokens.getUsernameFromToken("retired-token")).thenReturn("legacy");
        when(tokens.getRoleFromToken("retired-token")).thenReturn("CAISSIER");

        ResponseEntity<?> response = controller.validateToken("Bearer retired-token");

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertFalse(((TokenValidationResponse) response.getBody()).getValid());
        verify(tokens).getRoleFromToken("retired-token");
    }
}
