package ch.sghaier.mystocky.security;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.entities.users.UserRole;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Optional;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;

/**
 * JWT Authentication Filter
 */
@Slf4j
@Order(-100)
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtTokenProvider tokenProvider;

    public JwtAuthenticationFilter(JwtTokenProvider tokenProvider) {
        this.tokenProvider = tokenProvider;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain)
            throws ServletException, IOException {

        try {
            String token = getTokenFromRequest(request);

            if (token != null && tokenProvider.validateToken(token)) {
                String username = tokenProvider.getUsernameFromToken(token);
                String role = tokenProvider.getRoleFromToken(token);
                String userId = tokenProvider.getUserIdFromToken(token);

                if (userId == null || userId.isBlank()) {
                    log.warn("Token sans userId pour: {}", username);
                    rejectRequest(response, "Token utilisateur invalide");
                    return;
                }

                Optional<String> authority = mapAuthority(role);
                if (authority.isEmpty()) {
                    log.warn("Role JWT invalide pour {}: {}", username, role);
                    rejectRequest(response, "Rôle utilisateur non pris en charge");
                    return;
                }

                var auth = new UsernamePasswordAuthenticationToken(
                        userId,
                        null,
                        Collections.singletonList(new SimpleGrantedAuthority(authority.get()))
                );

                // Keep username in details for logging/auditing if needed.
                auth.setDetails(username);

                SecurityContextHolder.getContext().setAuthentication(auth);
                log.debug("Authentication definie pour {} avec {}", username, authority.get());
            }

        } catch (Exception e) {
            log.error("Erreur d'authentification JWT: {}", e.getMessage());
        }

        filterChain.doFilter(request, response);
    }

    private Optional<String> mapAuthority(String role) {
        if (role == null || role.isBlank()) {
            return Optional.empty();
        }
        String normalized = role.trim().toUpperCase(java.util.Locale.ROOT);
        try {
            UserRole.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
        return Optional.of("ROLE_" + normalized);
    }

    private void rejectRequest(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"status\":403,\"message\":\"" + message + "\"}");
    }

    private String getTokenFromRequest(HttpServletRequest request) {
        String bearerToken = request.getHeader("Authorization");

        if (bearerToken != null && bearerToken.startsWith("Bearer ")) {
            return bearerToken.substring(7);
        }

        return null;
    }
}
