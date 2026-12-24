package ch.sghaier.mystocky.seeders;

import ch.sghaier.mystocky.domain.entity.UserJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaUserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.UUID;

@Component
@ConditionalOnProperty(name = "mystocky.seed.default-users", havingValue = "true")
@Order(15)
@RequiredArgsConstructor
@Slf4j
public class AgentSeeder implements CommandLineRunner {

    private final JpaUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        String username = "agent";

        if (userRepository.findByUsername(username).isPresent()) {
            log.info("Agent deja existant");
            return;
        }

        String rawPassword = UUID.randomUUID().toString().replace("-", "").substring(0, 16);

        UserJpa agent = new UserJpa();
        agent.setId(UUID.randomUUID().toString());
        agent.setUsername(username);
        agent.setEmail("agent@mystocky.com");
        agent.setPasswordHash(passwordEncoder.encode(rawPassword));
        agent.setRole("AGENT");
        agent.setActif(true);
        agent.setAccountStatus("ACTIVE");
        agent.setDateCreation(LocalDateTime.now());
        userRepository.save(agent);

        log.warn("=======================================");
        log.warn(" AGENT CREE AVEC SUCCES ");
        log.warn(" username: agent");
        log.warn(" password: {}", rawPassword);
        log.warn("=======================================");
        log.warn(" CHANGEZ CE MOT DE PASSE APRES CONNEXION");
        log.warn("=======================================");
    }
}
