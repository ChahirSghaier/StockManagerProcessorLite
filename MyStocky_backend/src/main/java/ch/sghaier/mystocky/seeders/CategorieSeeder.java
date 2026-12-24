package ch.sghaier.mystocky.seeders;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@ConditionalOnProperty(name = "mystocky.seed.demo-data", havingValue = "true")
@Order(20)
@RequiredArgsConstructor
@Slf4j
public class CategorieSeeder implements CommandLineRunner {

    private final JpaCategoryRepository jpaCategoryRepository;

    @Override
    public void run(String... args) {
        List<CategorieSeed> seeds = List.of(
                new CategorieSeed("CAT-ALIM", "ALIMENTATION", "Produits alimentaires et epicerie"),
                new CategorieSeed("CAT-HYGI", "HYGIENE", "Produits hygiene et entretien"),
                new CategorieSeed("CAT-ELEC", "ELECTRONIQUE", "Accessoires et equipements electroniques")
        );

        int created = 0;

        for (CategorieSeed seed : seeds) {
            boolean exists = jpaCategoryRepository.findByNameIgnoreCase(seed.nom()).isPresent();
            if (exists) {
                continue;
            }

            CategoryJpa categorie = new CategoryJpa();
            categorie.setId(seed.id());
            categorie.setName(seed.nom());
            categorie.setDescription(seed.description());
            categorie.setActive(true);

            jpaCategoryRepository.save(categorie);
            created++;
        }

        if (created > 0) {
            log.info("Seed categories: {} categorie(s) creee(s).", created);
        } else {
            log.info("Seed categories: aucune creation (donnees deja presentes).");
        }
    }

    private record CategorieSeed(String id, String nom, String description) {
    }
}


