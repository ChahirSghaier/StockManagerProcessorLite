package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.ErrorResponse;
import ch.sghaier.mystocky.dto.auth.LoginRequest;
import ch.sghaier.mystocky.dto.auth.LoginResponse;
import ch.sghaier.mystocky.dto.auth.TokenValidationResponse;
import ch.sghaier.mystocky.dto.auth.UserResponse;
import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.entities.users.UserRole;
import ch.sghaier.mystocky.services.AdminUserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

@Slf4j
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AdminUserService adminUserService;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;

    /**
     * POST /api/auth/login
     */
    @PostMapping("/login")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        log.info("Tentative login: {}", request.getUsername());

        try {
            long totalUsers = adminUserService.countAll();
            UserJpa user = adminUserService.findByUsernameOrEmail(request.getUsername())
                    .orElseThrow(() -> {
                        log.warn("Utilisateur '{}' non trouve sur {} utilisateur(s) en base", request.getUsername(), totalUsers);
                        return new BadCredentialsException("Identifiants incorrects");
                    });

            String accountStatus = user.getAccountStatus();
            if ("SUSPENDED".equalsIgnoreCase(accountStatus)) {
                throw new Exception("Compte utilisateur suspendu");
            }
            if ("DISABLED".equalsIgnoreCase(accountStatus) || !Boolean.TRUE.equals(user.getActif())) {
                throw new Exception("Compte utilisateur inactif");
            }

            if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
                log.warn("Mot de passe incorrect pour: {}", request.getUsername());
                throw new BadCredentialsException("Identifiants incorrects");
            }

            if (!isSupportedRole(user.getRole())) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(new ErrorResponse("Ce compte utilise un rôle qui n'est plus pris en charge."));
            }

            String token = jwtTokenProvider.generateToken(
                    user.getUsername(),
                    user.getId(),
                    user.getRole()
            );

            UserResponse userResponse = new UserResponse(user.getId(), user.getNom(), UserRole.valueOf(user.getRole()));
            log.info("Login reussi pour: {} ({})", request.getUsername(), user.getRole());
            return ResponseEntity.ok(new LoginResponse(token, userResponse));

        } catch (BadCredentialsException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(new ErrorResponse("Identifiants incorrects"));
        } catch (Exception e) {
            log.error("Erreur login: {}", e.getMessage());
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage()));
        }
    }

    /**
     * POST /api/auth/validate
     */
    @PostMapping("/validate")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<?> validateToken(@RequestHeader("Authorization") String bearerToken) {
        try {
            if (!bearerToken.startsWith("Bearer ")) {
                throw new Exception("Format de token invalide");
            }

            String token = bearerToken.substring(7);

            if (jwtTokenProvider.validateToken(token)) {
                String username = jwtTokenProvider.getUsernameFromToken(token);
                String role = jwtTokenProvider.getRoleFromToken(token);
                if (!isSupportedRole(role)) {
                    return ResponseEntity.ok(new TokenValidationResponse(false, null, null));
                }
                return ResponseEntity.ok(new TokenValidationResponse(true, username, role));
            }

            return ResponseEntity.ok(new TokenValidationResponse(false, null, null));

        } catch (Exception e) {
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage()));
        }
    }

    private boolean isSupportedRole(String role) {
        if (role == null) {
            return false;
        }
        try {
            UserRole.valueOf(role.trim().toUpperCase(java.util.Locale.ROOT));
            return true;
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
