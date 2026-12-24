package ch.sghaier.mystocky.domain.invoice;

import ch.sghaier.mystocky.domain.entity.CategoryJpa;
import ch.sghaier.mystocky.domain.entity.CompanySettingsJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCategoryRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaCompanySettingsRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.domain.location.LocationType;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.produit.*;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.services.facture.InvoiceCommandService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.services.produit.ProduitService;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsCommand;
import ch.sghaier.mystocky.product.application.ConfigureProductUnitsUseCase;
import ch.sghaier.mystocky.product.application.UpdateProductCommand;
import ch.sghaier.mystocky.product.application.UpdateProductUseCase;
import ch.sghaier.mystocky.product.domain.PackagingRelation;
import ch.sghaier.mystocky.product.domain.ProductId;
import ch.sghaier.mystocky.product.domain.Unit;
import ch.sghaier.mystocky.pricing.domain.PricingChange;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
public class HistoricalCostSnapshotIntegrationTest {

    @Autowired
    private InvoiceCommandService invoiceCommandService;

    @Autowired
    private JpaInvoiceRepository jpaInvoiceRepository;

    @Autowired
    private JpaInvoiceLineRepository jpaInvoiceLineRepository;

    @Autowired
    private JpaCategoryRepository jpaCategoryRepository;

    @Autowired
    private JpaCompanySettingsRepository companySettingsRepository;

    @Autowired
    private JpaStockLocationRepository jpaStockLocationRepository;

    @Autowired
    private ProduitService produitService;

    @Autowired
    private UpdateProductUseCase updateProductUseCase;

    @Autowired
    private ConfigureProductUnitsUseCase configureProductUnitsUseCase;

    @Autowired
    private InvoiceMapper invoiceMapper;

    private String catId;

    @BeforeEach
    void setUp() {
        ensureFiscalConfiguration();
        UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                "test-user", null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(auth);

        ensureLocation("MAGASIN", LocationType.STORE);

        CategoryJpa cat = new CategoryJpa();
        cat.setId("cat-" + UUID.randomUUID());
        cat.setName("Categorie Test");
        cat.setActive(true);
        jpaCategoryRepository.save(cat);
        catId = cat.getId();
    }

    private void ensureFiscalConfiguration() {
        companySettingsRepository.deleteAll();
        CompanySettingsJpa settings = new CompanySettingsJpa();
        settings.setId("test-fiscal-configuration");
        settings.setCompanyName("Synthetic Test Company");
        settings.setCountry("TN");
        settings.setFiscalCountry("TN");
        companySettingsRepository.saveAndFlush(settings);
    }

    private void ensureLocation(String code, LocationType type) {
        if (jpaStockLocationRepository.findByCode(code).isPresent()) {
            return;
        }
        StockLocationJpa loc = new StockLocationJpa();
        loc.setId(UUID.randomUUID().toString());
        loc.setCode(code);
        loc.setLabel("Magasin " + code);
        loc.setType(type);
        loc.setKind(LocationKind.STORAGE_AREA);
        loc.setActive(true);
        loc.setCreatedAt(LocalDateTime.now());
        loc.setUpdatedAt(LocalDateTime.now());
        jpaStockLocationRepository.save(loc);
    }

    @Test
    @Transactional
    void testSnapshotCapturedAtSaleAndImmutableWhenProductPriceChanges() {
        // 1. Initial product with purchase price 100 HT
        ProduitResponse produit = produitService.createProduit(
                CreateProduitRequest.builder()
                        .sku("SKU-" + UUID.randomUUID())
                        .nom("Produit Test Immutabilite")
                        .categorieId(catId)
                        .taxCode("TVA_19")
                        .pricingInfo(PricingInfoRequest.builder()
                                .prixAchat(new BigDecimal("100.00"))
                                .prixVente(new BigDecimal("150.00"))
                                .devise("TND")
                                .tauxTva(new BigDecimal("0.19"))
                                .tvaApplicable(true)
                                .build())
                        .build(),
                "test-user"
        );
        String productId = produit.getId();

        produitService.adjustStock(
                productId,
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("100"))
                        .localisation("MAGASIN")
                        .operationType("INITIALIZATION")
                        .build(),
                "test-user",
                null
        );

        // 2. Create sales invoice for 1 piece
        CreateFactureRequest request = new CreateFactureRequest();
        request.setTypeFacture(TypeFacture.VENTE);
        request.setNumeroFacture("FAC-IMMUTABLE-" + System.currentTimeMillis());
        request.setDateEmission(LocalDate.now());

        LigneFactureRequest lineReq = new LigneFactureRequest();
        lineReq.setProduitId(productId);
        lineReq.setNomProduit("Produit Test Immutabilite");
        lineReq.setQuantite(1.0);
        lineReq.setUnite("piece");
        lineReq.setLocalisation("MAGASIN");
        lineReq.setPrixUnitaire(new BigDecimal("150.00"));
        request.setLignes(List.of(lineReq));

        FactureResponse created = invoiceCommandService.create(request, "test-user");
        assertNotNull(created);
        assertNotNull(created.getId());

        // 3. Verify snapshot captured in DB
        List<InvoiceLineJpa> lines = jpaInvoiceLineRepository.findByInvoice_Id(created.getId());
        assertEquals(1, lines.size());
        InvoiceLineJpa lineJpa = lines.get(0);
        assertThat(lineJpa.getCoutUnitaireHT()).isEqualByComparingTo("100.000");
        assertThat(lineJpa.getCoutTotalHT()).isEqualByComparingTo("100.000");

        // 4. Modify product purchase price to 130 HT
        updateProductUseCase.execute(new UpdateProductCommand(
                new ProductId(productId), null, null, null,
                new PricingChange(new BigDecimal("130.00"), new BigDecimal("150.00"), "TND", null, true,
                        new BigDecimal("0.19")),
                "test-user"));

        // 5. Reload invoice and verify historical cost remains strictly 100 HT
        List<InvoiceLineJpa> reloadedLines = jpaInvoiceLineRepository.findByInvoice_Id(created.getId());
        assertEquals(1, reloadedLines.size());
        InvoiceLineJpa reloadedLine = reloadedLines.get(0);
        assertThat(reloadedLine.getCoutUnitaireHT()).isEqualByComparingTo("100.000");
        assertThat(reloadedLine.getCoutTotalHT()).isEqualByComparingTo("100.000");

        // And via query mapper — R2.2-F: verify deterministic profit/margin at line and invoice level
        Facture facture = invoiceMapper.toFacture(
                jpaInvoiceRepository.findById(created.getId()).orElseThrow(),
                reloadedLines, List.of(), List.of()
        );
        assertEquals(1, facture.getLignes().size());
        LigneFacture lf = facture.getLignes().get(0);
        assertThat(lf.getCoutUnitaireHT()).isEqualByComparingTo("100.000");
        assertThat(lf.getCoutTotalHT()).isEqualByComparingTo("100.000");

        // R2.2-F: Line-level profit and margin
        assertNotNull(lf.getProfitHT(), "Profit HT must be computed for new invoice");
        assertNotNull(lf.getMargePct(), "Margin % must be computed for new invoice");
        // netHT should be ~150 HT (before TVA), cost = 100 → profit > 0
        assertThat(lf.getProfitHT().compareTo(BigDecimal.ZERO)).isGreaterThanOrEqualTo(0);

        // R2.2-F: Invoice-level aggregates
        assertNotNull(facture.getTotalCostHT(), "Invoice totalCostHT must be computed");
        assertNotNull(facture.getProfitHT(), "Invoice profitHT must be computed");
        assertNotNull(facture.getMargePct(), "Invoice margePct must be computed");
    }

    @Test
    @Transactional
    void testLegacyInvoicesWithNullCostRemainNullWithoutProductFallback() {
        String invoiceId = "INV-LEGACY-" + UUID.randomUUID();
        InvoiceJpa invoiceJpa = new InvoiceJpa();
        invoiceJpa.setId(invoiceId);
        invoiceJpa.setNumeroFacture("FAC-LEGACY-001");
        invoiceJpa.setType("VENTE");
        invoiceJpa.setNature("PRODUIT");
        invoiceJpa.setDateEmission(LocalDateTime.now());
        invoiceJpa.setMontantHt(150.0);
        invoiceJpa.setMontantTtc(178.5);
        jpaInvoiceRepository.save(invoiceJpa);

        InvoiceLineJpa legacyLine = new InvoiceLineJpa();
        legacyLine.setInvoice(invoiceJpa);
        legacyLine.setProductId("prod-legacy-123");
        legacyLine.setNomProduit("Ancien Produit");
        legacyLine.setQuantite(2.0);
        legacyLine.setUnite("piece");
        legacyLine.setPrixUnitaire(75.0);
        legacyLine.setNetHT(new BigDecimal("150.00"));
        legacyLine.setTotalTTC(new BigDecimal("178.50"));
        legacyLine.setCoutUnitaireHT(null); // NULL legacy cost
        legacyLine.setCoutTotalHT(null);    // NULL legacy cost
        jpaInvoiceLineRepository.save(legacyLine);

        // Convert to domain model and verify no artificial fallback is injected
        Facture facture = invoiceMapper.toFacture(invoiceJpa, List.of(legacyLine), List.of(), List.of());
        assertNotNull(facture);
        assertEquals(1, facture.getLignes().size());
        LigneFacture lf = facture.getLignes().get(0);
        assertNull(lf.getCoutUnitaireHT(), "Legacy line must have null coutUnitaireHT");
        assertNull(lf.getCoutTotalHT(), "Legacy line must have null coutTotalHT");

        // R2.2-F: null cost → null profit → null margin
        assertNull(lf.getProfitHT(), "Legacy line must have null profitHT");
        assertNull(lf.getMargePct(), "Legacy line must have null margePct");

        // R2.2-F: Invoice-level must also be null for legacy invoices
        assertNull(facture.getTotalCostHT(), "Legacy invoice must have null totalCostHT");
        assertNull(facture.getProfitHT(), "Legacy invoice must have null profitHT");
        assertNull(facture.getMargePct(), "Legacy invoice must have null margePct");
    }

    @Test
    @Transactional
    void testMultiUnitConversionCostSnapshot() {
        // 1 carton = 24 pieces, cost = 22.50 per piece (= 540 / 24)
        ProduitResponse produit = produitService.createProduit(
                CreateProduitRequest.builder()
                        .sku("SKU-" + UUID.randomUUID())
                        .nom("Produit Multi-Unite")
                        .categorieId(catId)
                        .taxCode("TVA_19")
                        .pricingInfo(PricingInfoRequest.builder()
                                .prixAchat(new BigDecimal("22.50"))
                                .prixVente(new BigDecimal("30.00"))
                                .devise("TND")
                                .tauxTva(new BigDecimal("0.19"))
                                .tvaApplicable(true)
                                .build())
                        // Money v2 requires an explicit purchase tariff for each non-base unit.
                        .attributs(java.util.Map.of(
                                "unitSystem", java.util.Map.of("baseUnit", "piece", "rules", List.of(
                                        java.util.Map.of("fromUnit", "carton", "toUnit", "piece", "factor", 24))),
                                "unitPricing", java.util.Map.of("achat",
                                        java.util.Map.of("carton", new BigDecimal("540.00")))))
                        .build(),
                "test-user"
        );
        String productId = produit.getId();

        configureProductUnitsUseCase.execute(new ConfigureProductUnitsCommand(
                new ProductId(productId), "piece",
                List.of(new PackagingRelation(new Unit("carton"), new Unit("piece"), new BigDecimal("24"))),
                java.util.Map.of(), java.util.Map.of("carton", new BigDecimal("540.00")), false, "test-user"));

        produitService.adjustStock(
                productId,
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("100"))
                        .localisation("MAGASIN")
                        .operationType("INITIALIZATION")
                        .build(),
                "test-user",
                null
        );

        // Sale: 2 cartons
        CreateFactureRequest request = new CreateFactureRequest();
        request.setTypeFacture(TypeFacture.VENTE);
        request.setNumeroFacture("FAC-MULTIUNIT-" + System.currentTimeMillis());
        request.setDateEmission(LocalDate.now());

        LigneFactureRequest lineReq = new LigneFactureRequest();
        lineReq.setProduitId(productId);
        lineReq.setNomProduit("Produit Multi-Unite");
        lineReq.setQuantite(2.0);
        lineReq.setUnite("carton");
        lineReq.setLocalisation("MAGASIN");
        lineReq.setPrixUnitaire(new BigDecimal("720.00")); // 24 * 30
        request.setLignes(List.of(lineReq));

        FactureResponse created = invoiceCommandService.create(request, "test-user");
        assertNotNull(created);

        List<InvoiceLineJpa> lines = jpaInvoiceLineRepository.findByInvoice_Id(created.getId());
        assertEquals(1, lines.size());
        InvoiceLineJpa line = lines.get(0);

        assertEquals("carton", line.getUnite());
        assertEquals(2.0, line.getQuantite());
        assertEquals("piece", line.getUniteBase());
        assertEquals(48.0, line.getQuantiteBase());
        assertThat(line.getCoutUnitaireHT()).as("V39 exact unit cost snapshot for a carton line")
                .isEqualByComparingTo("22.500");
        assertThat(line.getCoutTotalHT()).as("V39 exact total cost snapshot for a carton line")
                .isEqualByComparingTo("1080.000");

        // R2.2-F: Verify profit/margin via mapper on multi-unit invoice
        Facture facture = invoiceMapper.toFacture(
                jpaInvoiceRepository.findById(created.getId()).orElseThrow(),
                lines, List.of(), List.of()
        );
        LigneFacture lf = facture.getLignes().get(0);
        assertNotNull(lf.getProfitHT(), "Multi-unit line must have profitHT");
        assertNotNull(lf.getMargePct(), "Multi-unit line must have margePct");

        // Invoice-level
        assertNotNull(facture.getTotalCostHT(), "Multi-unit invoice must have totalCostHT");
        assertThat(facture.getTotalCostHT()).isEqualByComparingTo("1080.000");
        assertNotNull(facture.getProfitHT());
        assertNotNull(facture.getMargePct());
    }

    @Test
    @Transactional
    void testZeroMarginVenteAuPrixCoutant() {
        // Product where sale price = purchase price → profit = 0, margin = 0%
        ProduitResponse produit = produitService.createProduit(
                CreateProduitRequest.builder()
                        .sku("SKU-" + UUID.randomUUID())
                        .nom("Produit Prix Coutant")
                        .categorieId(catId)
                        .taxCode("EXO_0")
                        .pricingInfo(PricingInfoRequest.builder()
                                .prixAchat(new BigDecimal("100.00"))
                                .prixVente(new BigDecimal("100.00")) // Same as purchase
                                .devise("TND")
                                .tauxTva(new BigDecimal("0.00")) // No TVA for simplicity
                                .tvaApplicable(false)
                                .build())
                        .build(),
                "test-user"
        );
        String productId = produit.getId();

        produitService.adjustStock(
                productId,
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("50"))
                        .localisation("MAGASIN")
                        .operationType("INITIALIZATION")
                        .build(),
                "test-user",
                null
        );

        CreateFactureRequest request = new CreateFactureRequest();
        request.setTypeFacture(TypeFacture.VENTE);
        request.setNumeroFacture("FAC-ZERO-MARGIN-" + System.currentTimeMillis());
        request.setDateEmission(LocalDate.now());

        LigneFactureRequest lineReq = new LigneFactureRequest();
        lineReq.setProduitId(productId);
        lineReq.setNomProduit("Produit Prix Coutant");
        lineReq.setQuantite(5.0);
        lineReq.setUnite("piece");
        lineReq.setLocalisation("MAGASIN");
        lineReq.setPrixUnitaire(new BigDecimal("100.00"));
        request.setLignes(List.of(lineReq));

        FactureResponse created = invoiceCommandService.create(request, "test-user");
        assertNotNull(created);

        List<InvoiceLineJpa> lines = jpaInvoiceLineRepository.findByInvoice_Id(created.getId());
        Facture facture = invoiceMapper.toFacture(
                jpaInvoiceRepository.findById(created.getId()).orElseThrow(),
                lines, List.of(), List.of()
        );

        LigneFacture lf = facture.getLignes().get(0);

        // R2.2-F: profit=0 is a VALID value, not "data unavailable"
        assertNotNull(lf.getProfitHT(), "Zero profit must be non-null");
        assertThat(lf.getProfitHT()).isEqualByComparingTo("0.000");
        assertNotNull(lf.getMargePct(), "Zero margin must be non-null");
        assertThat(lf.getMargePct()).isEqualTo(0.00);

        // Invoice-level
        assertNotNull(facture.getProfitHT());
        assertThat(facture.getProfitHT()).isEqualByComparingTo("0.000");
        assertNotNull(facture.getMargePct());
        assertThat(facture.getMargePct()).isEqualTo(0.00);
    }

    @Test
    @Transactional
    void testNegativeMarginVenteAPerte() {
        // Product where sale price < purchase price → loss
        ProduitResponse produit = produitService.createProduit(
                CreateProduitRequest.builder()
                        .sku("SKU-" + UUID.randomUUID())
                        .nom("Produit Vente A Perte")
                        .categorieId(catId)
                        .taxCode("EXO_0")
                        .pricingInfo(PricingInfoRequest.builder()
                                .prixAchat(new BigDecimal("120.00"))
                                .prixVente(new BigDecimal("80.00")) // Selling below cost
                                .devise("TND")
                                .tauxTva(new BigDecimal("0.00"))
                                .tvaApplicable(false)
                                .build())
                        .build(),
                "test-user"
        );
        String productId = produit.getId();

        produitService.adjustStock(
                productId,
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("50"))
                        .localisation("MAGASIN")
                        .operationType("INITIALIZATION")
                        .build(),
                "test-user",
                null
        );

        CreateFactureRequest request = new CreateFactureRequest();
        request.setTypeFacture(TypeFacture.VENTE);
        request.setNumeroFacture("FAC-LOSS-" + System.currentTimeMillis());
        request.setDateEmission(LocalDate.now());

        LigneFactureRequest lineReq = new LigneFactureRequest();
        lineReq.setProduitId(productId);
        lineReq.setNomProduit("Produit Vente A Perte");
        lineReq.setQuantite(3.0);
        lineReq.setUnite("piece");
        lineReq.setLocalisation("MAGASIN");
        lineReq.setPrixUnitaire(new BigDecimal("80.00"));
        request.setLignes(List.of(lineReq));

        FactureResponse created = invoiceCommandService.create(request, "test-user");
        assertNotNull(created);

        List<InvoiceLineJpa> lines = jpaInvoiceLineRepository.findByInvoice_Id(created.getId());
        Facture facture = invoiceMapper.toFacture(
                jpaInvoiceRepository.findById(created.getId()).orElseThrow(),
                lines, List.of(), List.of()
        );

        LigneFacture lf = facture.getLignes().get(0);

        // R2.2-F: Negative profit (loss) is a valid financial indicator
        assertNotNull(lf.getProfitHT(), "Loss must produce non-null profitHT");
        assertThat(lf.getProfitHT().compareTo(BigDecimal.ZERO)).isLessThan(0);
        assertNotNull(lf.getMargePct(), "Loss must produce non-null margePct");
        assertThat(lf.getMargePct()).isLessThan(0.0);

        // Invoice-level
        assertNotNull(facture.getProfitHT());
        assertThat(facture.getProfitHT().compareTo(BigDecimal.ZERO)).isLessThan(0);
        assertNotNull(facture.getMargePct());
        assertThat(facture.getMargePct()).isLessThan(0.0);
    }

    @Test
    @Transactional
    void testZeroNetHTGivesNegativeProfitAndNullMargin() {
        // Line with 100% discount or 0 sale price: netHT = 0, cost = 50 → profit = -50, margin = null (cannot div by 0)
        ProduitResponse produit = produitService.createProduit(
                CreateProduitRequest.builder()
                        .sku("SKU-" + UUID.randomUUID())
                        .nom("Produit Echantillon Gratuit")
                        .categorieId(catId)
                        .taxCode("EXO_0")
                        .pricingInfo(PricingInfoRequest.builder()
                                .prixAchat(new BigDecimal("50.00"))
                                .prixVente(new BigDecimal("0.00"))
                                .devise("TND")
                                .tauxTva(new BigDecimal("0.00"))
                                .tvaApplicable(false)
                                .build())
                        .build(),
                "test-user"
        );
        String productId = produit.getId();

        produitService.adjustStock(
                productId,
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("10"))
                        .localisation("MAGASIN")
                        .operationType("INITIALIZATION")
                        .build(),
                "test-user",
                null
        );

        CreateFactureRequest request = new CreateFactureRequest();
        request.setTypeFacture(TypeFacture.VENTE);
        request.setNumeroFacture("FAC-ZERO-NET-" + System.currentTimeMillis());
        request.setDateEmission(LocalDate.now());

        LigneFactureRequest lineReq = new LigneFactureRequest();
        lineReq.setProduitId(productId);
        lineReq.setNomProduit("Produit Echantillon Gratuit");
        lineReq.setQuantite(1.0);
        lineReq.setUnite("piece");
        lineReq.setLocalisation("MAGASIN");
        lineReq.setPrixUnitaire(BigDecimal.ZERO);
        request.setLignes(List.of(lineReq));

        FactureResponse created = invoiceCommandService.create(request, "test-user");
        assertNotNull(created);

        List<InvoiceLineJpa> lines = jpaInvoiceLineRepository.findByInvoice_Id(created.getId());
        Facture facture = invoiceMapper.toFacture(
                jpaInvoiceRepository.findById(created.getId()).orElseThrow(),
                lines, List.of(), List.of()
        );

        LigneFacture lf = facture.getLignes().get(0);
        // profit = 0 - 50 = -50
        assertThat(lf.getProfitHT()).isEqualByComparingTo("-50.000");
        // margin = null when netHT <= 0
        assertNull(lf.getMargePct(), "Margin must be null when netHT is 0");
    }

    @Test
    @Transactional
    void testCancelledInvoicePreservesCostSnapshotWhileStatusIsCancelled() {
        // Create an invoice and cancel it: snapshot remains intact, status is ANNULEE
        ProduitResponse produit = produitService.createProduit(
                CreateProduitRequest.builder()
                        .sku("SKU-" + UUID.randomUUID())
                        .nom("Produit A Annuler")
                        .categorieId(catId)
                        .taxCode("EXO_0")
                        .pricingInfo(PricingInfoRequest.builder()
                                .prixAchat(new BigDecimal("60.00"))
                                .prixVente(new BigDecimal("90.00"))
                                .devise("TND")
                                .tauxTva(new BigDecimal("0.00"))
                                .tvaApplicable(false)
                                .build())
                        .build(),
                "test-user"
        );
        String productId = produit.getId();

        produitService.adjustStock(
                productId,
                AdjustStockRequest.builder()
                        .unite("piece")
                        .quantiteDelta(new BigDecimal("10"))
                        .localisation("MAGASIN")
                        .operationType("INITIALIZATION")
                        .build(),
                "test-user",
                null
        );

        CreateFactureRequest request = new CreateFactureRequest();
        request.setTypeFacture(TypeFacture.VENTE);
        request.setNumeroFacture("FAC-CANCEL-" + System.currentTimeMillis());
        request.setDateEmission(LocalDate.now());

        LigneFactureRequest lineReq = new LigneFactureRequest();
        lineReq.setProduitId(productId);
        lineReq.setNomProduit("Produit A Annuler");
        lineReq.setQuantite(2.0);
        lineReq.setUnite("piece");
        lineReq.setLocalisation("MAGASIN");
        lineReq.setPrixUnitaire(new BigDecimal("90.00"));
        request.setLignes(List.of(lineReq));

        FactureResponse created = invoiceCommandService.create(request, "test-user");
        assertNotNull(created);

        // Cancel invoice
        InvoiceJpa invoiceJpa = jpaInvoiceRepository.findById(created.getId()).orElseThrow();
        invoiceJpa.setStatut("ANNULEE");
        invoiceJpa.setMotifAnnulation("Erreur de saisie");
        jpaInvoiceRepository.save(invoiceJpa);

        // Reload and verify
        List<InvoiceLineJpa> lines = jpaInvoiceLineRepository.findByInvoice_Id(created.getId());
        Facture facture = invoiceMapper.toFacture(invoiceJpa, lines, List.of(), List.of());

        assertEquals(ch.sghaier.mystocky.entities.facture.FactureStatus.ANNULEE, facture.getStatut());
        LigneFacture lf = facture.getLignes().get(0);
        assertThat(lf.getCoutTotalHT()).isEqualByComparingTo("120.000"); // 2 * 60
        assertThat(lf.getProfitHT()).isEqualByComparingTo("60.000");     // 180 - 120
    }
}
