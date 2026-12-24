package ch.sghaier.mystocky.architecture;

import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.lang.syntax.ArchRuleDefinition;
import org.junit.jupiter.api.Test;

class StockArchitectureTest {

    @Test
    void domainStockShouldNotDependOnLegacyPackages() {
        var importedClasses = new ClassFileImporter().importPackages("ch.sghaier.mystocky.domain.stock");

        var rule = ArchRuleDefinition.noClasses()
                .that()
                .resideInAPackage("..domain.stock..")
                .should()
                .dependOnClassesThat()
                .resideInAPackage("..legacy..");

        rule.check(importedClasses);
    }
}
