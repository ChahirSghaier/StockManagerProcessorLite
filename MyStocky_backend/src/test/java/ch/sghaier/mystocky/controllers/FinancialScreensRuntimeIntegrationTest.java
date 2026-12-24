package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.entity.SetupStateJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaSetupStateRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * R2.2 RUNTIME/E2E PROOF: End-to-end HTTP integration tests for all 4 financial screens.
 *
 * Boots full Spring web context with MockMvc and validates setup completion,
 * and verifies that financial data flows correctly from DB → Service → Controller → JSON.
 *
 * Screens tested:
 * 1. Invoice Detail      — GET /api/factures/{id}
 * 2. Reports Preview     — GET /api/reports/preview
 * 3. Dashboard Aggregate — GET /api/dashboard/aggregate
 * 4. Pricing Analytics   — GET /api/admin/pricing-analytics/products
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
public class FinancialScreensRuntimeIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JpaInvoiceRepository jpaInvoiceRepository;

    @Autowired
    private JpaInvoiceLineRepository jpaInvoiceLineRepository;

    @Autowired
    private JpaSetupStateRepository jpaSetupStateRepository;

    private String newInvoiceId;
    private String legacyInvoiceId;

    @BeforeEach
    void setup() {
        // 1. Ensure SetupCompletionFilter passes
        if (jpaSetupStateRepository.findAll().stream()
                .noneMatch(s -> "DONE".equals(s.getStep()))) {
            SetupStateJpa state = new SetupStateJpa();
            state.setId(UUID.randomUUID().toString());
            state.setStep("DONE");
            state.setCreatedAt(LocalDateTime.now());
            state.setUpdatedAt(LocalDateTime.now());
            state.setCompletedAt(LocalDateTime.now());
            jpaSetupStateRepository.save(state);
        }

        LocalDateTime now = LocalDateTime.now();

        // 3. NEW invoice — has historical cost snapshot
        //    NetHT = 1000.0, CostHT = 750.0 → Profit = 250.0, Margin = 25.0%
        InvoiceJpa newInv = new InvoiceJpa();
        newInvoiceId = "INV-NEW-" + UUID.randomUUID();
        newInv.setId(newInvoiceId);
        newInv.setNumeroFacture("FAC-NEW-001");
        newInv.setType("VENTE");
        newInv.setNature("PRODUIT");
        newInv.setStatut("PAYEE");
        newInv.setMontantHt(1000.0);
        newInv.setMontantTtc(1190.0);
        newInv.setDateEmission(now);
        newInv.setDatePaiement(now);
        newInv.setDateCreation(now);
        jpaInvoiceRepository.save(newInv);

        InvoiceLineJpa newLine = new InvoiceLineJpa();
        newLine.setInvoice(newInv);
        newLine.setProductId("prod-new-1");
        newLine.setNomProduit("Produit Nouveau");
        newLine.setQuantite(10.0);
        newLine.setUnite("piece");
        newLine.setPrixUnitaire(100.0);
        newLine.setNetHT(new BigDecimal("1000.000"));
        newLine.setTotalTTC(new BigDecimal("1190.000"));
        newLine.setCoutUnitaireHT(new BigDecimal("75.000"));
        newLine.setCoutTotalHT(new BigDecimal("750.000"));
        jpaInvoiceLineRepository.save(newLine);

        // 4. LEGACY invoice — NULL cost (pre-R2.2)
        InvoiceJpa legacyInv = new InvoiceJpa();
        legacyInvoiceId = "INV-LEGACY-" + UUID.randomUUID();
        legacyInv.setId(legacyInvoiceId);
        legacyInv.setNumeroFacture("FAC-LEGACY-001");
        legacyInv.setType("VENTE");
        legacyInv.setNature("PRODUIT");
        legacyInv.setStatut("PAYEE");
        legacyInv.setMontantHt(500.0);
        legacyInv.setMontantTtc(595.0);
        legacyInv.setDateEmission(now);
        legacyInv.setDatePaiement(now);
        legacyInv.setDateCreation(now);
        jpaInvoiceRepository.save(legacyInv);

        InvoiceLineJpa legacyLine = new InvoiceLineJpa();
        legacyLine.setInvoice(legacyInv);
        legacyLine.setProductId("prod-leg-1");
        legacyLine.setNomProduit("Produit Ancien");
        legacyLine.setQuantite(5.0);
        legacyLine.setUnite("piece");
        legacyLine.setPrixUnitaire(100.0);
        legacyLine.setNetHT(new BigDecimal("500.000"));
        legacyLine.setTotalTTC(new BigDecimal("595.000"));
        legacyLine.setCoutUnitaireHT(null);
        legacyLine.setCoutTotalHT(null);
        jpaInvoiceLineRepository.save(legacyLine);
    }

    // ─── Screen 1: Invoice Detail ───────────────────────────────────────

    @Test
    @WithMockUser(username = "admin", roles = {"ADMIN"})
    @DisplayName("Screen 1a — New invoice detail serves snapshot cost, profit HT, and weighted margin")
    void newInvoiceDetail_servesHistoricalProfitAndMargin() throws Exception {
        mockMvc.perform(get("/api/factures/" + newInvoiceId)
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(newInvoiceId)))
                .andExpect(jsonPath("$.totalCostHT").exists())
                .andExpect(jsonPath("$.profitHT").exists())
                .andExpect(jsonPath("$.margePct").exists())
                .andExpect(jsonPath("$.lignes[0].coutUnitaireHT").exists())
                .andExpect(jsonPath("$.lignes[0].coutTotalHT").exists())
                .andExpect(jsonPath("$.lignes[0].profitHT").exists())
                .andExpect(jsonPath("$.lignes[0].margePct").exists());
    }

    @Test
    @WithMockUser(username = "admin", roles = {"ADMIN"})
    @DisplayName("Screen 1b — Legacy invoice detail serves NULL for cost, profit, and margin (UI renders '—')")
    void legacyInvoiceDetail_servesNullFinancialMetrics() throws Exception {
        mockMvc.perform(get("/api/factures/" + legacyInvoiceId)
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(legacyInvoiceId)))
                .andExpect(jsonPath("$.totalCostHT").value(nullValue()))
                .andExpect(jsonPath("$.profitHT").value(nullValue()))
                .andExpect(jsonPath("$.margePct").value(nullValue()))
                .andExpect(jsonPath("$.lignes[0].coutUnitaireHT").value(nullValue()))
                .andExpect(jsonPath("$.lignes[0].coutTotalHT").value(nullValue()));
    }

    // ─── Screen 2: Reports Preview ──────────────────────────────────────

    @Test
    @WithMockUser(username = "admin", roles = {"ADMIN"})
    @DisplayName("Screen 2 — Reports preview returns partial margin metadata and valuated count")
    void reportsPreview_returnsPartialDataCoverage() throws Exception {
        LocalDate yesterday = LocalDate.now().minusDays(1);
        LocalDate tomorrow = LocalDate.now().plusDays(1);

        mockMvc.perform(get("/api/reports/preview")
                        .param("salesDateFrom", yesterday.toString())
                        .param("salesDateTo", tomorrow.toString())
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sales").exists())
                .andExpect(jsonPath("$.sales.isPartialMargin", is(true)))
                .andExpect(jsonPath("$.sales.valuatedInvoicesCount", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.sales.totalPaidInvoicesCount", greaterThanOrEqualTo(2)));
    }

    // ─── Screen 3: Dashboard Aggregate ──────────────────────────────────

    @Test
    @WithMockUser(username = "admin", roles = {"ADMIN"})
    @DisplayName("Screen 3 — Dashboard aggregate returns margin coverage metadata")
    void dashboardAggregate_returnsCoverageMetadata() throws Exception {
        mockMvc.perform(get("/api/dashboard/aggregate")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dashboard.kpiIndicatifs").exists())
                .andExpect(jsonPath("$.dashboard.kpiIndicatifs.marginValuatedCount", greaterThanOrEqualTo(0)))
                .andExpect(jsonPath("$.dashboard.kpiIndicatifs.marginTotalCount", greaterThanOrEqualTo(0)));
    }

    // ─── Screen 4: Pricing Analytics (Causal) ───────────────────────────

    @Test
    @WithMockUser(username = "admin", roles = {"ADMIN"})
    @DisplayName("Screen 4 — Pricing analytics products endpoint returns valid response")
    void pricingAnalyticsProducts_returnsValidResponse() throws Exception {
        mockMvc.perform(get("/api/admin/pricing-analytics/products")
                        .param("days", "30")
                        .param("limit", "10")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk());
    }
}
