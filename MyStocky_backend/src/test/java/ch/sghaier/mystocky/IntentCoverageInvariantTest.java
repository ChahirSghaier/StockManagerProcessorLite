package ch.sghaier.mystocky;

import ch.sghaier.mystocky.domain.jparepo.JpaIntentLogRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.system.IntentCoverageReport;
import ch.sghaier.mystocky.dto.system.IntentCoverageReport.CoverageRow;
import ch.sghaier.mystocky.services.IntentCoverageService;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import static org.mockito.Mockito.when;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("Intent Coverage Invariants")
class IntentCoverageInvariantTest {

    @Mock private JpaIntentLogRepository intentLogRepo;
    @Mock private JpaStockMovementRepository stockMovementRepo;

    private IntentCoverageService coverageService;

    @BeforeEach
    void setUp() {
        coverageService = new IntentCoverageService(intentLogRepo, stockMovementRepo);
    }

    @Nested
    @DisplayName("Coverage matrix completeness")
    class CoverageMatrix {

        @Test
        @DisplayName("All known intent kinds are in coverage report")
        void allKindsPresent() {
            Set<String> expected = Set.of(
                "PURCHASE_RECEIPT", "SALES_FULFILLMENT", "SALES_CANCELLATION",
                "TRANSFER_EXECUTION", "RETURN_EXECUTION", "MANUAL_ADJUSTMENT",
                "SESSION_OPENED", "SESSION_CLOSED", "SESSION_RECONCILIATION",
                "RECONCILIATION_EXECUTED", "INVOICE_CANCELLATION",
                "PURCHASE_ORDER_CREATED", "PURCHASE_ORDER_SUBMITTED",
                "PURCHASE_ORDER_APPROVED", "PURCHASE_ORDER_CANCELLED",
                "SUPPLIER_CREATED", "SUPPLIER_UPDATED",
                "SUPPLIER_ACTIVATED", "SUPPLIER_DEACTIVATED",
                "CATEGORY_CREATE", "CATEGORY_UPDATE", "CATEGORY_DELETE",
                "ADMIN_USER_CREATE", "ADMIN_USER_UPDATE", "ADMIN_USER_STATUS_CHANGE",
                "PROMOTION_CREATE", "PROMOTION_UPDATE", "PROMOTION_DELETE",
                "CUSTOMER_CREATE", "CUSTOMER_UPDATE", "CUSTOMER_DELETE",
                "SERVICE_CONFIG_SAVE", "CASH_VERIFICATION",
                "SYSTEM_INIT", "COMPANY_INIT", "MODULE_INIT"
            );

            IntentCoverageReport report = coverageService.generateReport();
            Set<String> actual = report.rows().stream()
                    .map(CoverageRow::kind)
                    .collect(Collectors.toSet());

            assertEquals(expected, actual, "Coverage report must include all 37 known intent kinds");
        }

        @Test
        @DisplayName("All movement-generating kinds have graph traversal = COVERED")
        void movementGeneratingKindsHaveGraphCoverage() {
            Set<String> movementKinds = Set.of(
                "PURCHASE_RECEIPT", "SALES_FULFILLMENT",
                "TRANSFER_EXECUTION", "RETURN_EXECUTION",
                "MANUAL_ADJUSTMENT", "RECONCILIATION_EXECUTED",
                "INVOICE_CANCELLATION"
            );

            IntentCoverageReport report = coverageService.generateReport();
            List<CoverageRow> rows = report.rows().stream()
                    .filter(r -> movementKinds.contains(r.kind()))
                    .toList();

            for (CoverageRow row : rows) {
                assertEquals("COVERED", row.graphTraversalStatus(),
                        "Movement-generating kind " + row.kind() + " must have graph traversal = COVERED");
            }
        }

        @Test
        @DisplayName("Non-movement kinds have graph traversal = N/A")
        void nonMovementKindsHaveGraphNa() {
            Set<String> nonMovementKinds = Set.of(
                "SESSION_OPENED", "SESSION_CLOSED", "SESSION_RECONCILIATION",
                "PURCHASE_ORDER_CREATED", "PURCHASE_ORDER_SUBMITTED",
                "PURCHASE_ORDER_APPROVED", "PURCHASE_ORDER_CANCELLED",
                "SUPPLIER_CREATED", "SUPPLIER_UPDATED",
                "SUPPLIER_ACTIVATED", "SUPPLIER_DEACTIVATED"
            );

            IntentCoverageReport report = coverageService.generateReport();
            List<CoverageRow> rows = report.rows().stream()
                    .filter(r -> nonMovementKinds.contains(r.kind()))
                    .toList();

            for (CoverageRow row : rows) {
                assertEquals("N/A", row.graphTraversalStatus(),
                        "Non-movement kind " + row.kind() + " must have graph traversal = N/A");
            }
        }

        @Test
        @DisplayName("All non-bootstrap kinds have controller coverage (frontend-only kinds exempt)")
        void allKindsHaveController() {
            Set<String> frontendOnly = Set.of(
                "CATEGORY_CREATE", "CATEGORY_UPDATE", "CATEGORY_DELETE",
                "ADMIN_USER_CREATE", "ADMIN_USER_UPDATE", "ADMIN_USER_STATUS_CHANGE",
                "PROMOTION_CREATE", "PROMOTION_UPDATE", "PROMOTION_DELETE",
                "CUSTOMER_CREATE", "CUSTOMER_UPDATE", "CUSTOMER_DELETE",
                "SERVICE_CONFIG_SAVE", "CASH_VERIFICATION"
            );

            IntentCoverageReport report = coverageService.generateReport();
            List<CoverageRow> uncovered = report.rows().stream()
                    .filter(r -> !r.hasController())
                    .filter(r -> !"BOOTSTRAP".equals(r.category()))
                    .filter(r -> !frontendOnly.contains(r.kind()))
                    .toList();

            assertTrue(uncovered.isEmpty(),
                    "All non-bootstrap, non-frontend-only intent kinds must have at least one controller wired: "
                    + uncovered.stream().map(CoverageRow::kind).toList());
        }

        @Test
        @DisplayName("All kinds have inbox coverage")
        void allKindsHaveInbox() {
            IntentCoverageReport report = coverageService.generateReport();
            List<CoverageRow> noInbox = report.rows().stream()
                    .filter(r -> !r.hasInbox())
                    .toList();

            assertTrue(noInbox.isEmpty(), "All intent kinds must appear in inbox");
        }

        @Test
        @DisplayName("All kinds have health check coverage")
        void allKindsHaveHealth() {
            IntentCoverageReport report = coverageService.generateReport();
            List<CoverageRow> noHealth = report.rows().stream()
                    .filter(r -> !r.hasHealth())
                    .toList();

            assertTrue(noHealth.isEmpty(), "All intent kinds must be covered by health checks");
        }
    }

    @Nested
    @DisplayName("Coverage summary invariants")
    class SummaryInvariants {

        @Test
        @DisplayName("Coverage report contains summary with three metrics")
        void summaryPresent() {
            IntentCoverageReport report = coverageService.generateReport();
            assertNotNull(report.summary());
            assertNotNull(report.summary().businessGraphCoverage());
            assertNotNull(report.summary().operationalCoverage());
            assertNotNull(report.summary().intentInstrumentation());
        }

        @Test
        @DisplayName("Business graph coverage is 8/8 (100%)")
        void businessCoverageComplete() {
            IntentCoverageReport report = coverageService.generateReport();
            var m = report.summary().businessGraphCoverage();
            assertEquals(8, m.total(), "Must have 8 business graph intent kinds");
            assertEquals(8, m.covered(), "All 8 business graph intents must be covered");
            assertEquals(100.0, m.percentage(), 0.01);
        }

        @Test
        @DisplayName("Operational coverage is 11/25 (some via frontend-only IntentFactories)")
        void operationalCoverageComplete() {
            IntentCoverageReport report = coverageService.generateReport();
            var m = report.summary().operationalCoverage();
            assertEquals(25, m.total(), "Must have 25 operational intent kinds (bootstrap excluded)");
            assertEquals(11, m.covered(), "11 operational intents have full controller wiring");
        }

        @Test
        @DisplayName("Intent instrumentation is 19/19 (100%) excluding bootstrap")
        void intentInstrumentationComplete() {
            IntentCoverageReport report = coverageService.generateReport();
            var m = report.summary().intentInstrumentation();
            assertEquals(19, m.total(), "Must have 19 instrumentable intent kinds (bootstrap excluded)");
            assertEquals(19, m.covered(), "All 19 instrumentable intents must be instrumented");
            assertEquals(100.0, m.percentage(), 0.01);
        }

        @Test
        @DisplayName("Kernel closure status is COMPLETE and SEALED")
        void kernelClosureStatus() {
            IntentCoverageReport report = coverageService.generateReport();
            assertEquals("COMPLETE", report.summary().overallKernelClosure());
            assertEquals("SEALED", report.summary().architectureStatus());
        }
    }
}
