package ch.sghaier.mystocky;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;

class S194ArchitectureGuardsTest {
    private static final List<String> MODULES = List.of(
            "procurement", "returns", "sales", "transfer", "inventory", "product", "pricing");

    private static JavaClasses productionClasses;

    @BeforeAll
    static void importProductionClasses() {
        productionClasses = new ClassFileImporter()
                .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("ch.sghaier.mystocky");
    }

    @Test
    void moduleDomainsDoNotDependOnJpaRestDtosOrSpringMvc() {
        noClasses().that().resideInAnyPackage(
                        "..procurement.domain..", "..returns.domain..", "..sales.domain..",
                        "..transfer.domain..", "..inventory.domain..", "..product.domain..", "..pricing.domain..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..persistence..", "..internal.jpa..", "..domain.entity..", "..domain.jparepo..",
                        "..controllers..", "..dto..", "..api.dto..", "org.springframework.web..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void pricingDomainDoesNotDependOnItsMoneyPersistenceCodec() {
        noClasses().that().resideInAnyPackage("..pricing.domain..")
                .should().dependOnClassesThat().resideInAnyPackage("..pricing.internal.persistence..")
                .check(productionClasses);
    }

    @Test
    void moduleApplicationLayersDoNotDependOnJpaRepositoriesOrRestDtos() {
        noClasses().that().resideInAnyPackage(
                        "..procurement.application..", "..returns.application..", "..sales.application..",
                        "..transfer.application..", "..inventory.application..", "..product.application..", "..pricing.application..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..persistence..", "..internal.jpa..", "..domain.entity..", "..domain.jparepo..",
                        "..controllers..", "..dto..", "..api.dto..", "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void inventoryApplicationDoesNotDependOnInventoryInternals() {
        noClasses().that().resideInAnyPackage("..inventory.application..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..inventory.internal..", "..inventory.internal.jpa..", "..controllers..",
                        "..domain.entity..", "..domain.jparepo..", "..dto..", "..api.dto..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void inventoryMutationControllersDoNotDependOnPersistenceAdapters() {
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.AdminInventoryController")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..internal.jpa..", "..persistence..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.InventorySessionController")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..internal.jpa..", "..persistence..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
        noClasses().that().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.controllers.admin.InventoryReservationController")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..internal.jpa..", "..persistence..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void procurementApplicationDoesNotDependOnItsInfrastructurePackage() {
        noClasses().that().resideInAnyPackage("..procurement.application..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..procurement.internal..", "..procurement.persistence..", "..domain.jparepo..",
                        "..domain.entity..", "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void moduleApiControllersDoNotDependOnJpaRepositories() {
        noClasses().that().resideInAnyPackage(
                        "..procurement.api..", "..returns.api..", "..sales.api..",
                        "..transfer.api..", "..inventory.api..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..persistence..", "..internal.jpa..", "..domain.entity..", "..domain.jparepo..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void moduleBoundariesDoNotDependOnAnotherModulesInternalPackages() {
        for (String module : MODULES) {
            List<String> publicPackages = List.of(
                    ".." + module + ".api..", ".." + module + ".domain..", ".." + module + ".application..");
            List<String> foreignInternals = new ArrayList<>();
            for (String other : MODULES) {
                if (!other.equals(module)) foreignInternals.add(".." + other + ".internal..");
            }

            noClasses().that().resideInAnyPackage(publicPackages.toArray(String[]::new))
                    .should().dependOnClassesThat().resideInAnyPackage(foreignInternals.toArray(String[]::new))
                    .check(productionClasses);
        }
    }

    @Test
    void productRestControllerDoesNotDependOnJpaOrPersistence() {
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.ProduitController")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..persistence..", "..internal.jpa..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void receivingControllerDoesNotDependOnProcurementInfrastructureOrJpa() {
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.admin.ReceivingController")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..procurement.internal..", "..procurement.persistence..", "..domain.entity..",
                        "..domain.jparepo..", "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void invoiceControllerDoesNotDependOnJpaOrTheLegacyInvoiceCommandWriter() {
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.FactureController")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..internal.jpa..", "..persistence..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.FactureController")
                .should().dependOnClassesThat().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.services.facture.InvoiceCommandService")
                .check(productionClasses);
    }

    @Test
    void invoiceCancellationUseCaseDependsOnlyOnInvoicePortsAndDomainPolicy() {
        noClasses().that().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceUseCase")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..services.facture..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void invoiceReturnUseCasesAreControllerWiredAndDoNotDependOnPersistenceOrRest() {
        for (String useCase : List.of(
                "ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnUseCase",
                "ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnUseCase")) {
            noClasses().that().haveFullyQualifiedName(useCase)
                    .should().dependOnClassesThat().resideInAnyPackage(
                            "..domain.jparepo..", "..internal.jpa..", "..persistence..", "..dto..",
                            "..controllers..", "org.springframework.data.jpa.repository..")
                    .check(productionClasses);
            classes().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.FactureController")
                    .should().dependOnClassesThat().haveFullyQualifiedName(useCase)
                    .check(productionClasses);
        }
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.FactureController")
                .should().dependOnClassesThat().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.services.facture.InvoiceReturnService")
                .check(productionClasses);
    }

    @Test
    void invoiceReturnPolicyDoesNotDependOnFrameworkPersistenceOrTransport() {
        noClasses().that().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.sales.domain.invoice.InvoiceReturnPolicy")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.jparepo..", "..internal.jpa..", "..persistence..", "..dto..",
                        "..controllers..", "org.springframework..", "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void simplePaymentUseCaseUsesApplicationBoundaryAndControllerWiresIt() {
        noClasses().that().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..dto..", "..controllers..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
        classes().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.FactureController")
                .should().dependOnClassesThat().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase")
                .check(productionClasses);
    }

    @Test
    void batchPaymentUseCaseUsesApplicationBoundaryAndControllerWiresIt() {
        noClasses().that().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.sales.application.invoice.PayInvoiceBatchUseCase")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..dto..", "..controllers..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
        classes().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.FactureController")
                .should().dependOnClassesThat().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.sales.application.invoice.PayInvoiceBatchUseCase")
                .check(productionClasses);
    }

    @Test
    void refundPaymentUseCaseUsesPortsAndControllerWiresIt() {
        noClasses().that().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.sales.application.invoice.RefundPaymentUseCase")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..dto..", "..controllers..",
                        "..services.facture..", "org.springframework.data.jpa.repository..")
                .check(productionClasses);
        classes().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.FactureController")
                .should().dependOnClassesThat().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.sales.application.invoice.RefundPaymentUseCase")
                .check(productionClasses);
    }

    @Test
    void immediateTransferControllerUsesOnlyTheApplicationUseCaseForMutation() {
        classes().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.AdminTransferController")
                .should().dependOnClassesThat().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.transfer.application.immediate.ImmediateTransferUseCase")
                .check(productionClasses);
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.AdminTransferController")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..internal..", "..persistence..",
                        "org.springframework.data.jpa.repository..")
                .check(productionClasses);
        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.AdminTransferController")
                .should().dependOnClassesThat().haveFullyQualifiedName(
                        "ch.sghaier.mystocky.services.stock.StockTransferService")
                .check(productionClasses);
    }

    @Test
    void immediateTransferApplicationDependsOnPortsRatherThanInfrastructure() {
        noClasses().that().resideInAnyPackage("..transfer.application.immediate..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..transfer.internal..", "..domain.entity..", "..domain.jparepo..", "..dto..",
                        "..controllers..", "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }

    @Test
    void immediateTransferDomainIsFrameworkAndTransportIndependent() {
        noClasses().that().resideInAnyPackage("..transfer.domain.immediate..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "..domain.entity..", "..domain.jparepo..", "..dto..", "..controllers..",
                        "org.springframework..", "org.springframework.data.jpa.repository..")
                .check(productionClasses);
    }
}
