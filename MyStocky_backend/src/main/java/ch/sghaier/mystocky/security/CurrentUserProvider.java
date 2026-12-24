package ch.sghaier.mystocky.security;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Map;

@Component
public class CurrentUserProvider {

    public String getCurrentUserId() {
        Authentication authentication = getAuthenticationOrThrow();

        String userId = extractUserId(authentication.getPrincipal());
        if (isInvalid(userId)) {
            userId = extractUserId(authentication.getDetails());
        }

        if (isInvalid(userId)) {
            throw unauthenticated();
        }

        return userId;
    }

    public String getCurrentUsername() {
        Authentication authentication = getAuthenticationOrThrow();

        String username = extractDisplayName(authentication.getDetails());
        if (isInvalid(username)) {
            username = extractDisplayName(authentication.getPrincipal());
        }

        if (isInvalid(username)) {
            return getCurrentUserId();
        }

        return username;
    }

    public boolean hasRole(String role) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            return false;
        }

        String normalizedRole = normalizeRole(role);
        for (GrantedAuthority authority : authentication.getAuthorities()) {
            if (authority == null || authority.getAuthority() == null) {
                continue;
            }
            if (normalizeRole(authority.getAuthority()).equals(normalizedRole)) {
                return true;
            }
        }
        return false;
    }

    public boolean hasAuthenticatedUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.isAuthenticated() && !isInvalid(String.valueOf(authentication.getPrincipal()));
    }

    private static Authentication getAuthenticationOrThrow() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw unauthenticated();
        }
        return authentication;
    }

    private static String extractUserId(Object source) {
        if (source == null) {
            return null;
        }
        if (source instanceof String value) {
            return normalize(value);
        }
        if (source instanceof UserDetails userDetails) {
            return normalize(userDetails.getUsername());
        }
        if (source instanceof Map<?, ?> claims) {
            return normalize(String.valueOf(claims.get("userId")));
        }
        return normalize(String.valueOf(source));
    }

    private static String extractDisplayName(Object source) {
        if (source == null) {
            return null;
        }
        if (source instanceof String value) {
            return normalize(value);
        }
        if (source instanceof UserDetails userDetails) {
            return normalize(userDetails.getUsername());
        }
        if (source instanceof Map<?, ?> claims) {
            String fullName = normalize(String.valueOf(claims.get("fullName")));
            if (!isInvalid(fullName)) {
                return fullName;
            }
            String username = normalize(String.valueOf(claims.get("username")));
            if (!isInvalid(username)) {
                return username;
            }
            String email = normalize(String.valueOf(claims.get("email")));
            if (!isInvalid(email)) {
                return email;
            }
            return normalize(String.valueOf(claims.get("userId")));
        }
        return normalize(String.valueOf(source));
    }

    private static String normalizeRole(String roleOrAuthority) {
        if (roleOrAuthority == null) {
            return "";
        }

        String value = roleOrAuthority.trim().toUpperCase(Locale.ROOT);
        if (value.startsWith("ROLE_")) {
            return value;
        }
        return "ROLE_" + value;
    }

    private static String normalize(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static boolean isInvalid(String value) {
        return value == null
                || value.isBlank()
                || "null".equalsIgnoreCase(value)
                || "anonymousUser".equalsIgnoreCase(value);
    }

    private static ResponseStatusException unauthenticated() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, "Utilisateur non authentifié");
    }
}
