package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.charts.ChartsDataResponse;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaProductRepository;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DashboardChartsServiceTest {

    @Mock
    private JpaProductRepository jpaProductRepository;
    @Mock
    private InvoiceQueryService invoiceQueryService;

    @InjectMocks
    private DashboardChartsService chartsService;

    @Test
    void getAllChartsShouldReturnTemporalSummaryAndCharts() {
        LocalDateTime now = LocalDateTime.now();

        ProductJpa productA = new ProductJpa();
        productA.setId("p-a");
        productA.setNom("Produit A");
        productA.setActif(true);
        productA.setStatut("EN_STOCK");
        productA.setDateModification(now.minusDays(1));
        productA.setPrixAchat(new BigDecimal("10"));
        productA.setPrixVente(new BigDecimal("20"));
        ProductJpa productB = new ProductJpa();
        productB.setId("p-b");
        productB.setNom("Produit B");
        productB.setActif(true);
        productB.setStatut("EN_COMMANDE");
        productB.setDateModification(now.minusDays(2));
        productB.setPrixAchat(new BigDecimal("8"));
        productB.setPrixVente(new BigDecimal("12"));
        Facture paidSale = Facture.builder()
                .id("f-1")
                .type(TypeFacture.VENTE)
                .statut(FactureStatus.PAYEE)
                .dateCreation(now.minusDays(1))
                .dateEmission(LocalDate.now().minusDays(1))
                .datePaiement(now.minusHours(12))
                .montantTTC(new BigDecimal("200"))
                .documentScanne(new byte[]{1, 2})
                .lignes(List.of(
                        line("p-a", "Produit A", 6d, new BigDecimal("20")),
                        line("p-b", "Produit B", 4d, new BigDecimal("12"))
                ))
                .build();

        Facture validatedSale = Facture.builder()
                .id("f-2")
                .type(TypeFacture.VENTE)
                .statut(FactureStatus.VALIDEE)
                .dateCreation(now.minusDays(2))
                .dateEmission(LocalDate.now().minusDays(2))
                .montantTTC(new BigDecimal("140"))
                .lignes(List.of(
                        line("p-a", "Produit A", 3d, new BigDecimal("20"))
                ))
                .build();

        Facture pendingSale = Facture.builder()
                .id("f-3")
                .type(TypeFacture.VENTE)
                .statut(FactureStatus.EN_ATTENTE)
                .dateCreation(now.minusDays(3))
                .dateEmission(LocalDate.now().minusDays(3))
                .montantTTC(new BigDecimal("80"))
                .lignes(List.of(line("p-b", "Produit B", 2d, new BigDecimal("12"))))
                .build();

        when(jpaProductRepository.findByActifTrue(any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(productA, productB)));
        when(invoiceQueryService.loadFacturesSince(
                any(LocalDateTime.class),
                anyInt()
        )).thenReturn(List.of(paidSale, validatedSale, pendingSale));

        ChartsDataResponse charts = chartsService.getAllCharts("30d");

        assertNotNull(charts);
        assertEquals("30d", charts.appliedPeriod());
        assertNotNull(charts.temporalSummary());
        assertEquals(3, charts.temporalSummary().salesInvoices());
        assertEquals(0, charts.temporalSummary().purchaseInvoices());
        assertEquals(1, charts.temporalSummary().paidInvoices());
        assertEquals(1, charts.temporalSummary().pendingInvoices());
        assertEquals(3, charts.temporalSummary().withDocumentInvoices());
        assertEquals(0, charts.temporalSummary().missingDocumentInvoices());

        assertNotNull(charts.stockChart());
        assertEquals(List.of("En stock", "En commande", "Rupture"), charts.stockChart().labels());

        assertNotNull(charts.invoiceChart());
        assertEquals(List.of("Payees", "Validees", "En attente"), charts.invoiceChart().labels());
        assertEquals(1, charts.invoiceChart().datasets().get(0).data().get(0));
        assertEquals(1, charts.invoiceChart().datasets().get(0).data().get(1));
        assertEquals(1, charts.invoiceChart().datasets().get(0).data().get(2));

        assertNotNull(charts.revenueChart());
        assertEquals(30, charts.revenueChart().labels().size());

        assertNotNull(charts.topProductsChart());
        assertTrue(charts.topProductsChart().labels().size() >= 1);
        assertNotNull(charts.topProductsChart().insights());
        assertTrue(charts.topProductsChart().insights().stream().anyMatch(item -> "p-a".equals(item.productId())));
    }

    @Test
    void getAllChartsShouldFilterBy7DaysRange() {
        LocalDateTime now = LocalDateTime.now();

        ProductJpa product = new ProductJpa();
        product.setId("p-x");
        product.setNom("Produit X");
        product.setActif(true);
        product.setStatut("EN_STOCK");
        product.setDateModification(now.minusDays(1));
        product.setPrixAchat(new BigDecimal("5"));
        product.setPrixVente(new BigDecimal("10"));
        Facture recent = Facture.builder()
                .id("f-recent")
                .type(TypeFacture.VENTE)
                .statut(FactureStatus.PAYEE)
                .dateCreation(now.minusDays(2))
                .datePaiement(now.minusDays(2))
                .montantTTC(new BigDecimal("100"))
                .lignes(List.of(line("p-x", "Produit X", 5d, new BigDecimal("10"))))
                .build();

        Facture old = Facture.builder()
                .id("f-old")
                .type(TypeFacture.VENTE)
                .statut(FactureStatus.PAYEE)
                .dateCreation(now.minusDays(20))
                .datePaiement(now.minusDays(20))
                .montantTTC(new BigDecimal("120"))
                .lignes(List.of(line("p-x", "Produit X", 6d, new BigDecimal("10"))))
                .build();

        when(jpaProductRepository.findByActifTrue(any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(product)));
        when(invoiceQueryService.loadFacturesSince(
                any(LocalDateTime.class),
                anyInt()
        )).thenReturn(List.of(recent));

        ChartsDataResponse charts = chartsService.getAllCharts("7d");

        assertEquals("7d", charts.appliedPeriod());
        assertEquals(1, charts.temporalSummary().totalInvoices());
        assertEquals(1, charts.temporalSummary().paidInvoices());
    }

    private LigneFacture line(String productId, String name, double qty, BigDecimal unitPrice) {
        return LigneFacture.builder()
                .produitId(productId)
                .nomProduit(name)
                .quantite(qty)
                .unite("u")
                .prixUnitaire(unitPrice)
                .sousTotal(unitPrice.multiply(BigDecimal.valueOf(qty)))
                .build();
    }
}
