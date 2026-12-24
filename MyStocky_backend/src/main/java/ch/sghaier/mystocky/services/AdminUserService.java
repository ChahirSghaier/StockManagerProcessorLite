package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import ch.sghaier.mystocky.domain.spec.AdminUserSpecifications;
import ch.sghaier.mystocky.dto.admin.AdminUserResponse;
import ch.sghaier.mystocky.dto.admin.AdminUserUpsertRequest;
import ch.sghaier.mystocky.entities.users.UserRole;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional
public class AdminUserService {

    private static final String LEGACY_RETIRED_ROLE = "CAISSIER";
    private static final String ACCOUNT_ACTIVE = "ACTIVE";
    private static final String ACCOUNT_SUSPENDED = "SUSPENDED";
    private static final String ACCOUNT_DISABLED = "DISABLED";

    private final JpaUserRepository jpaUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final AgentDailySessionService dailySessionService;

    @Transactional(readOnly = true)
    public Optional<UserJpa> findByUsernameOrEmail(String usernameOrEmail) {
        String key = usernameOrEmail.trim().toLowerCase(java.util.Locale.ROOT);
        return jpaUserRepository.findByUsername(key)
                .or(() -> jpaUserRepository.findByEmail(key));
    }

    @Transactional(readOnly = true)
    public long countAll() {
        return jpaUserRepository.count();
    }

    @Transactional(readOnly = true)
    public List<AdminUserResponse> listUsers(String query, String role, String status) {
        return listUsers(query, role, status, Pageable.unpaged()).getContent();
    }

    @Transactional(readOnly = true)
    public Page<AdminUserResponse> listUsers(String query, String role, String status, Pageable pageable) {
        String normalizedQuery = normalize(query);
        String roleFilter = parseRoleStrOrNull(role);
        String statusFilter = parseAccountStatusOrNull(status);

        Specification<UserJpa> spec = Specification.where(null);

        if (roleFilter != null) {
            spec = spec.and(AdminUserSpecifications.hasRole(roleFilter));
        }

        if (statusFilter != null) {
            spec = spec.and(AdminUserSpecifications.hasAccountStatus(statusFilter));
        }

        if (normalizedQuery != null) {
            spec = spec.and(AdminUserSpecifications.search(normalizedQuery));
        }

        if (pageable.isUnpaged()) {
            List<UserJpa> results = jpaUserRepository.findAll(
                    spec,
                    Sort.by(Sort.Direction.DESC, "dateCreation")
            );
            return new org.springframework.data.domain.PageImpl<>(
                    results.stream().map(this::toResponse).toList(),
                    Pageable.ofSize(Math.max(results.size(), 1)).withPage(0),
                    results.size()
            );
        }

        return jpaUserRepository.findAll(spec, pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public AdminUserResponse getUser(String userId) {
        return toResponse(findUserOrThrow(userId));
    }

    public AdminUserResponse createUser(AdminUserUpsertRequest request, String actorUserId) {
        String username = requireValue(request.getUsername(), "username est obligatoire");
        String email = requireValue(request.getEmail(), "email est obligatoire");
        String fullName = requireValue(request.getFullName(), "fullName est obligatoire");
        String password = requireValue(request.getPassword(), "password est obligatoire a la creation");

        validatePassword(password);
        validateUniqueness(username, email, null);

        UserJpa user = new UserJpa();
        user.setId(java.util.UUID.randomUUID().toString());
        user.setUsername(username);
        user.setEmail(email);
        user.setNom(fullName);
        user.setRole(parseRole(request.getRole()).name());
        user.setAccountStatus(parseAccountStatus(request.getStatus()));
        user.setActif(isActiveStatus(parseAccountStatus(request.getStatus())));
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setDateCreation(LocalDateTime.now());
        user.setGender(normalize(request.getGender()));
        user.setPreferredLanguage(normalize(request.getPreferredLanguage()));

        UserJpa saved = jpaUserRepository.save(user);
        auditService.log(
                "CREATE",
                "SUCCESS",
                "Creation utilisateur admin: " + saved.getUsername(),
                saved.getId(),
                "USER",
                actorUserId
        );
        return toResponse(saved);
    }

    public AdminUserResponse updateUser(String userId, AdminUserUpsertRequest request, String actorUserId) {
        UserJpa existing = findUserOrThrow(userId);

        String username = requireValue(request.getUsername(), "username est obligatoire");
        String email = requireValue(request.getEmail(), "email est obligatoire");
        String fullName = requireValue(request.getFullName(), "fullName est obligatoire");

        validateUniqueness(username, email, existing.getId());

        existing.setUsername(username);
        existing.setEmail(email);
        existing.setNom(fullName);
        existing.setRole(resolveUpdatedRole(existing, request.getRole()));
        applyAccountStatus(existing, parseAccountStatus(request.getStatus()), actorUserId);

        String incomingPassword = normalize(request.getPassword());
        if (incomingPassword != null) {
            validatePassword(incomingPassword);
            existing.setPasswordHash(passwordEncoder.encode(incomingPassword));
        }

        existing.setGender(normalize(request.getGender()));
        existing.setPreferredLanguage(normalize(request.getPreferredLanguage()));

        UserJpa saved = jpaUserRepository.save(existing);
        auditService.log(
                "UPDATE",
                "SUCCESS",
                "Mise a jour utilisateur admin: " + saved.getUsername(),
                saved.getId(),
                "USER",
                actorUserId
        );
        return toResponse(saved);
    }

    public AdminUserResponse updateStatus(String userId, String requestedStatus, Boolean legacyActive, String actorUserId) {
        String targetStatus = parseAccountStatus(resolveStatusRequest(requestedStatus, legacyActive));
        if (Objects.equals(userId, actorUserId) && !isActiveStatus(targetStatus)) {
            throw new ConflictException("Vous ne pouvez pas vous desactiver vous-meme");
        }

        UserJpa existing = findUserOrThrow(userId);
        applyAccountStatus(existing, targetStatus, actorUserId);

        UserJpa saved = jpaUserRepository.save(existing);
        auditService.log(
                "UPDATE_STATUS",
                "SUCCESS",
                "Changement statut utilisateur: " + saved.getUsername() + " -> " + toStatusValue(saved),
                saved.getId(),
                "USER",
                actorUserId
        );
        return toResponse(saved);
    }

    public void deleteUser(String userId, String actorUserId) {
        if (Objects.equals(userId, actorUserId)) {
            throw new ConflictException("Vous ne pouvez pas supprimer votre propre compte");
        }

        UserJpa existing = findUserOrThrow(userId);

        if (isAdminRole(existing.getRole()) && jpaUserRepository.countByRoleAndActifTrue("ADMIN") <= 1) {
            throw new ConflictException("Suppression refusée: au moins un administrateur actif est requis");
        }

        jpaUserRepository.deleteById(existing.getId());
        auditService.log(
                "DELETE",
                "SUCCESS",
                "Suppression utilisateur admin: " + existing.getUsername(),
                existing.getId(),
                "USER",
                actorUserId
        );
    }

    private AdminUserResponse toResponse(UserJpa user) {
        return AdminUserResponse.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .fullName(user.getNom())
                .role(toRoleValue(user.getRole()))
                .status(toStatusValue(user))
                .gender(user.getGender())
                .preferredLanguage(user.getPreferredLanguage())
                .createdAt(user.getDateCreation())
                .lastLogin(user.getDateLastLogin())
                .build();
    }

    private void applyAccountStatus(UserJpa user, String status, String actorUserId) {
        if (isAdminRole(user.getRole()) && !isActiveStatus(status) && jpaUserRepository.countByRoleAndActifTrue("ADMIN") <= 1) {
            throw new ConflictException("Opération refusée: au moins un administrateur actif est requis");
        }

        user.setAccountStatus(status);
        user.setActif(isActiveStatus(status));

        if (isAgentRole(user.getRole()) && !isActiveStatus(status)) {
            String presence = ACCOUNT_SUSPENDED.equals(status) ? "SUSPENDED" : "DISABLED";
            dailySessionService.markAdministrativePresence(
                    user.getId(),
                    user.getNom() != null ? user.getNom() : user.getUsername(),
                    presence,
                    "Action admin par " + actorUserId
            );
        }
    }

    private boolean isAdminRole(String role) {
        return "ADMIN".equals(role);
    }

    private boolean isAgentRole(String role) {
        return "AGENT".equals(role);
    }

    private boolean isActiveStatus(String status) {
        return ACCOUNT_ACTIVE.equals(status);
    }

    private String toStatusValue(UserJpa user) {
        String status = normalizeAccountStatus(user.getAccountStatus(), user.getActif());
        if (ACCOUNT_SUSPENDED.equals(status)) {
            return "suspended";
        }
        if (ACCOUNT_DISABLED.equals(status)) {
            return "disabled";
        }
        return "active";
    }

    private String resolveStatusRequest(String requestedStatus, Boolean legacyActive) {
        String normalizedStatus = normalize(requestedStatus);
        if (normalizedStatus != null) {
            return normalizedStatus;
        }
        if (legacyActive != null) {
            return Boolean.TRUE.equals(legacyActive) ? "active" : "disabled";
        }
        throw new IllegalArgumentException("status est obligatoire");
    }

    private String normalizeAccountStatus(String accountStatus, Boolean actif) {
        String normalized = normalize(accountStatus);
        if (normalized == null) {
            return Boolean.TRUE.equals(actif) ? ACCOUNT_ACTIVE : ACCOUNT_DISABLED;
        }
        return parseAccountStatus(normalized);
    }

    private String toRoleValue(String role) {
        if (role == null) {
            return "agent";
        }
        return role.toLowerCase(Locale.ROOT);
    }

    private void validateUniqueness(String username, String email, String currentUserId) {
        jpaUserRepository.findByUsername(username).ifPresent(user -> {
            if (!Objects.equals(user.getId(), currentUserId)) {
                throw new ConflictException("username deja utilise");
            }
        });

        jpaUserRepository.findByEmail(email).ifPresent(user -> {
            if (!Objects.equals(user.getId(), currentUserId)) {
                throw new ConflictException("email deja utilise");
            }
        });
    }

    private UserJpa findUserOrThrow(String userId) {
        return jpaUserRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("Utilisateur introuvable: " + userId));
    }

    private UserRole parseRole(String role) {
        String normalizedRole = normalize(role);
        if (normalizedRole == null) {
            throw new IllegalArgumentException("role est obligatoire");
        }

        try {
            return UserRole.valueOf(normalizedRole.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("role invalide: " + role);
        }
    }

    private String resolveUpdatedRole(UserJpa existing, String requestedRole) {
        String normalizedRequested = normalize(requestedRole);
        if (isLegacyRetiredRole(existing.getRole()) && isLegacyRetiredRole(normalizedRequested)) {
            return existing.getRole();
        }
        return parseRole(normalizedRequested).name();
    }

    private boolean isLegacyRetiredRole(String role) {
        return role != null && LEGACY_RETIRED_ROLE.equalsIgnoreCase(role.trim());
    }

    private String parseRoleStrOrNull(String role) {
        String normalizedRole = normalize(role);
        if (normalizedRole == null) {
            return null;
        }
        return parseRole(normalizedRole).name();
    }

    private String parseAccountStatus(String status) {
        String normalizedStatus = normalize(status);
        if (normalizedStatus == null) {
            throw new IllegalArgumentException("status est obligatoire");
        }

        if ("active".equalsIgnoreCase(normalizedStatus)) {
            return ACCOUNT_ACTIVE;
        }
        if ("inactive".equalsIgnoreCase(normalizedStatus) || "disabled".equalsIgnoreCase(normalizedStatus)) {
            return ACCOUNT_DISABLED;
        }
        if ("suspended".equalsIgnoreCase(normalizedStatus) || "suspendu".equalsIgnoreCase(normalizedStatus)) {
            return ACCOUNT_SUSPENDED;
        }

        throw new IllegalArgumentException("status invalide: " + status);
    }

    private String parseAccountStatusOrNull(String status) {
        String normalizedStatus = normalize(status);
        if (normalizedStatus == null) {
            return null;
        }
        return parseAccountStatus(normalizedStatus);
    }

    private void validatePassword(String password) {
        String normalized = normalize(password);
        if (normalized == null || normalized.length() < 6) {
            throw new IllegalArgumentException("password doit contenir au moins 6 caracteres");
        }
    }

    private String requireValue(String value, String message) {
        String normalized = normalize(value);
        if (normalized == null) {
            throw new IllegalArgumentException(message);
        }
        return normalized;
    }

    private String normalize(String value) {
        if (value == null) {
            return null;
        }

        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return null;
        }

        return trimmed.toLowerCase(Locale.ROOT).equals("null") ? null : trimmed;
    }
}
