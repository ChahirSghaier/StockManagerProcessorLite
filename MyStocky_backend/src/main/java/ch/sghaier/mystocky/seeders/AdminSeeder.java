package ch.sghaier.mystocky.seeders;

import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.UUID;

@Component
@ConditionalOnProperty(name = "mystocky.seed.default-users", havingValue = "true")
@RequiredArgsConstructor
@Slf4j
public class AdminSeeder implements CommandLineRunner {

    private final JpaUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {

        String adminUsername = "admin";

        if (userRepository.findByUsername(adminUsername).isPresent()) {
            log.info("Admin deja existant");
            return;
        }

        String rawPassword = UUID.randomUUID().toString().replace("-", "").substring(0, 16);

        UserJpa admin = new UserJpa();
        admin.setId(UUID.randomUUID().toString());
        admin.setUsername(adminUsername);
        admin.setEmail("admin@mystocky.com");
        admin.setPasswordHash(passwordEncoder.encode(rawPassword));
        admin.setRole("ADMIN");
        admin.setActif(true);
        admin.setAccountStatus("ACTIVE");
        admin.setDateCreation(LocalDateTime.now());
        userRepository.save(admin);

        log.warn("=======================================");
        log.warn(" ADMIN CREE AVEC SUCCES ");
        log.warn(" username: admin");
        log.warn(" password: {}", rawPassword);
        log.warn("=======================================");
        log.warn(" CHANGEZ CE MOT DE PASSE APRES CONNEXION");
        log.warn("=======================================");
    }
}
