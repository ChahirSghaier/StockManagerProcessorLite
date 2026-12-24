package ch.sghaier.mystocky.architecture;

import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

class InvoiceArchitectureTest {

    @Test
    void invoiceCommandServiceDoesNotDependOnLegacyStockPorts() {
        noClasses()
                .that()
                .haveFullyQualifiedName("ch.sghaier.mystocky.services.facture.InvoiceCommandService")
                .should()
                .dependOnClassesThat()
                .haveFullyQualifiedName("ch.sghaier.mystocky.services.produit.IStockService")
                .orShould()
                .dependOnClassesThat()
                .haveFullyQualifiedName("ch.sghaier.mystocky.services.facture.StockImpactCalculator")
                .check(new ClassFileImporter()
                        .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                        .importPackages("ch.sghaier.mystocky"));
    }
}
