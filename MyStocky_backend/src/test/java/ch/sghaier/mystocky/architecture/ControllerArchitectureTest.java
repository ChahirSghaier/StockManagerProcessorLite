package ch.sghaier.mystocky.architecture;

import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("Architecture — Controller contracts")
class ControllerArchitectureTest {

    private static final String CONTROLLER_PKG = "ch.sghaier.mystocky.controllers..";

    @Nested
    @DisplayName("No controller bypasses IntentLogService")
    class NoStockWriteBypass {

        @Test
        @DisplayName("No controller injects StockWriteService")
        void noControllerUsesStockWriteService() {
            noClasses()
                .that().resideInAnyPackage(CONTROLLER_PKG)
                .should().dependOnClassesThat()
                .haveFullyQualifiedName("ch.sghaier.mystocky.services.StockWriteService")
                .because("Controllers must not write stock directly; use IntentLogService")
                .check(new ClassFileImporter()
                    .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                    .importPackages("ch.sghaier.mystocky"));
        }

        @Test
        @DisplayName("No controller injects JpaStockMovementRepository")
        void noControllerUsesStockMovementRepo() {
            noClasses()
                .that().resideInAnyPackage(CONTROLLER_PKG)
                .should().dependOnClassesThat()
                .haveFullyQualifiedName("ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository")
                .because("Controllers must not query movements directly")
                .check(new ClassFileImporter()
                    .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                    .importPackages("ch.sghaier.mystocky"));
        }

        @Test
        @DisplayName("StockController uses only the RC2 facade")
        void stockControllerDoesNotDependOnLegacyWorkflowService() {
            noClasses()
                .that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.StockController")
                .should().dependOnClassesThat()
                .haveFullyQualifiedName("ch.sghaier.mystocky.services.stock.StockWorkflowService")
                .because("StockController must cross the RC2 boundary through StockWorkflowFacade")
                .check(new ClassFileImporter()
                    .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                    .importPackages("ch.sghaier.mystocky"));
        }
    }

    @Nested
    @DisplayName("IntentLogService wiring")
    class IntentLogServiceWiring {

        @Test
        @DisplayName("All mutation controllers have IntentLogService")
        void mutationControllersHaveIntentLog() {
            classes()
                .that().resideInAnyPackage(CONTROLLER_PKG)
                .and().haveSimpleNameEndingWith("Controller")
                .should().dependOnClassesThat()
                .haveFullyQualifiedName("ch.sghaier.mystocky.services.IntentLogService")
                .orShould().haveSimpleName("HealthController")
                .orShould().haveSimpleName("AuthController")
                .orShould().haveSimpleName("SetupController")
                .orShould().haveSimpleName("StockBalanceController")
                .orShould().haveSimpleName("DashboardController")
                .orShould().haveSimpleName("ChartsController")
                .orShould().haveSimpleName("UiConfigController")
                .orShould().haveSimpleName("ExportController")
                .orShould().haveSimpleName("ReportsController")
                .orShould().haveSimpleName("CategorieController")
                .orShould().haveSimpleName("CustomerController")
                .orShould().haveSimpleName("NotificationController")
                .orShould().haveSimpleName("AuditController")
                .orShould().haveSimpleName("PricingAnalyticsController")
                .orShould().haveSimpleName("AdminDecisionMetricsController")
                .orShould().haveSimpleName("CacheStatsController")
                .orShould().haveSimpleName("AdminPosCashConfigurationController")
                .orShould().haveSimpleName("AgentPosCashConfigurationController")
                .orShould().haveSimpleName("AdminSeedController")
                .orShould().haveSimpleName("AdminUserController")
                .orShould().haveSimpleName("CrmController")
                .orShould().haveSimpleName("AgentStockLocationController")
                .orShould().haveSimpleName("AdminStockLocationController")
                .orShould().haveSimpleName("AdminStockUnitController")
                .orShould().haveSimpleName("ServiceDefinitionController")
                .orShould().haveSimpleName("ServiceExecutionController")
                .orShould().haveSimpleName("ServiceRevenueController")
                .orShould().haveSimpleName("ProduitImageController")
                .orShould().haveSimpleName("DashboardOptimizationSettingsController")
                .orShould().haveSimpleName("ExplainController")
                .orShould().haveSimpleName("SystemController")
                .orShould().haveSimpleName("InventoryReservationController")
                .orShould().haveSimpleName("IntentLogController")
                .orShould().haveSimpleName("AgentDailySessionController")
                .orShould().haveSimpleName("AgentFactureController")
                .orShould().haveSimpleName("AdminDailySessionController")
                .orShould().haveSimpleName("SystemHealthController")
                .orShould().haveSimpleName("AdminPromotionController")
                .orShould().haveSimpleName("CausalDiffController")
                .orShould().haveSimpleName("CausalQueryController")
                .because("Controllers with mutations must wire IntentLogService")
                .check(new ClassFileImporter()
                    .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                    .importPackages("ch.sghaier.mystocky"));
        }
    }
}
