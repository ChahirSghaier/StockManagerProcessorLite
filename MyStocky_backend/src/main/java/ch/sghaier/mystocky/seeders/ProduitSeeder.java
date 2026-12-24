package ch.sghaier.mystocky.seeders;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.dto.produit.AdjustStockRequest;
import ch.sghaier.mystocky.dto.produit.CreateProduitRequest;
import ch.sghaier.mystocky.dto.produit.PricingInfoRequest;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.services.IProduitService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Component
@ConditionalOnProperty(name = "mystocky.seed.demo-data", havingValue = "true")
@Order(30)
@RequiredArgsConstructor
@Slf4j
public class ProduitSeeder implements CommandLineRunner {

    private static final String SEED_USER = "seed-system";

    private final IProduitService produitService;
    private final JpaProductRepository jpaProductRepository;
    private final JpaCategoryRepository jpaCategoryRepository;

    @Override
    public void run(String... args) {
        List<ProduitSeed> seeds = buildSeeds();

        int created = 0;
        int skipped = 0;

        for (ProduitSeed seed : seeds) {
            if (jpaProductRepository.findBySku(seed.sku()).isPresent()) {
                skipped++;
                continue;
            }

            String categorieId = resolveCategorieId(seed.categorieNom());
            if (categorieId == null) {
                log.warn(
                        "Seed produit ignore (categorie manquante): sku={} categorie={}",
                        seed.sku(),
                        seed.categorieNom()
                );
                skipped++;
                continue;
            }

            Map<String, AdjustStockRequest> stockByUnit = new LinkedHashMap<>();
            stockByUnit.put(
                    seed.unite(),
                    AdjustStockRequest.builder()
                            .unite(seed.unite())
                            .quantiteDelta(seed.quantiteInitiale())
                            .quantiteMin(seed.quantiteMin())
                            .quantiteMax(seed.quantiteMax())
                            .localisation(seed.localisation())
                            .build()
            );

            CreateProduitRequest request = CreateProduitRequest.builder()
                    .sku(seed.sku())
                    .nom(seed.nom())
                    .description(seed.description())
                    .categorieId(categorieId)
                    .pricingInfo(PricingInfoRequest.builder()
                            .prixAchat(seed.prixAchat())
                            .prixVente(seed.prixVente())
                            .devise("TND")
                            .build())
                    .stock(stockByUnit)
                    .codeBarres(seed.codeBarres())
                    .build();

            produitService.createProduit(request, SEED_USER);
            created++;
        }

        log.info("Seed produits: {} cree(s), {} ignore(s).", created, skipped);
    }

    private String resolveCategorieId(String categorieNom) {
        if (categorieNom == null || categorieNom.isBlank()) {
            return null;
        }

        Optional<String> id = jpaCategoryRepository.findByNameIgnoreCase(categorieNom)
                .map(CategoryJpa::getId);

        return id.orElse(null);
    }

    private List<ProduitSeed> buildSeeds() {
        return List.of(
                new ProduitSeed("SKU-ALIM-001", "Pates 500g", "ALIMENTATION", "u", "ENTREPOT_A", q(180), q(40), q(500), q(1.250), q(1.900), "619000000001"),
                new ProduitSeed("SKU-ALIM-002", "Huile Olive 1L", "ALIMENTATION", "l", "ENTREPOT_A", q(95), q(20), q(250), q(14.500), q(19.900), "619000000002"),
                new ProduitSeed("SKU-ALIM-003", "Riz Long 1kg", "ALIMENTATION", "kg", "ENTREPOT_B", q(130), q(35), q(400), q(3.200), q(4.950), "619000000003"),
                new ProduitSeed("SKU-ALIM-004", "Cafe Moulu 250g", "ALIMENTATION", "u", "ENTREPOT_B", q(110), q(25), q(260), q(5.300), q(7.200), "619000000004"),
                new ProduitSeed("SKU-ALIM-005", "Harissa 135g", "ALIMENTATION", "u", "ENTREPOT_A", q(145), q(30), q(360), q(1.150), q(1.850), "619000000011"),
                new ProduitSeed("SKU-ALIM-006", "Tomate Concentree 400g", "ALIMENTATION", "u", "ENTREPOT_B", q(150), q(32), q(380), q(1.450), q(2.250), "619000000012"),

                new ProduitSeed("SKU-HYGI-001", "Savon Liquide 300ml", "HYGIENE", "u", "ENTREPOT_A", q(160), q(30), q(420), q(2.750), q(3.950), "619000000005"),
                new ProduitSeed("SKU-HYGI-002", "Shampooing 400ml", "HYGIENE", "u", "ENTREPOT_A", q(120), q(25), q(300), q(6.200), q(8.900), "619000000006"),
                new ProduitSeed("SKU-HYGI-003", "Eau de Javel 2L", "HYGIENE", "l", "ENTREPOT_B", q(85), q(20), q(220), q(2.400), q(3.450), "619000000007"),
                new ProduitSeed("SKU-HYGI-004", "Lessive 1.5L", "HYGIENE", "l", "ENTREPOT_A", q(78), q(18), q(210), q(8.300), q(11.900), "619000000013"),
                new ProduitSeed("SKU-HYGI-005", "Papier Toilette x6", "HYGIENE", "u", "ENTREPOT_B", q(90), q(22), q(240), q(4.900), q(7.400), "619000000014"),

                new ProduitSeed("SKU-ELEC-001", "Chargeur USB-C 20W", "ELECTRONIQUE", "u", "ENTREPOT_A", q(70), q(15), q(180), q(22.000), q(29.900), "619000000008"),
                new ProduitSeed("SKU-ELEC-002", "Multiprise 5 ports", "ELECTRONIQUE", "u", "ENTREPOT_B", q(55), q(12), q(140), q(18.500), q(25.000), "619000000009"),
                new ProduitSeed("SKU-ELEC-003", "Cables HDMI 2m", "ELECTRONIQUE", "u", "ENTREPOT_B", q(90), q(20), q(240), q(9.400), q(14.500), "619000000010"),
                new ProduitSeed("SKU-ELEC-004", "Routeur WiFi AX", "ELECTRONIQUE", "u", "ENTREPOT_A", q(32), q(8), q(90), q(88.000), q(119.000), "619000000015"),
                new ProduitSeed("SKU-ELEC-005", "Casque Bluetooth", "ELECTRONIQUE", "u", "ENTREPOT_B", q(46), q(10), q(120), q(39.500), q(58.000), "619000000016")
        );
    }

    private BigDecimal q(double value) {
        return BigDecimal.valueOf(value);
    }

    private record ProduitSeed(
            String sku,
            String nom,
            String categorieNom,
            String unite,
            String localisation,
            BigDecimal quantiteInitiale,
            BigDecimal quantiteMin,
            BigDecimal quantiteMax,
            BigDecimal prixAchat,
            BigDecimal prixVente,
            String codeBarres
    ) {
        private String description() {
            return "Seed produit demo - " + nom;
        }
    }
}




