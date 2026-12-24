package ch.sghaier.mystocky.stock;

import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;

class StockCommandArchitectureTest {
    private static final ClassFileImporter IMPORTER = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS);

    @Test
    void applicationHasNoJpaOrRestDtoDependencies() {
        noClasses().that().resideInAnyPackage("ch.sghaier.mystocky.stock.application..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "ch.sghaier.mystocky.domain.entity..",
                        "ch.sghaier.mystocky.domain.jparepo..",
                        "org.springframework.data..",
                        "org.springframework.web..",
                        "ch.sghaier.mystocky.dto.stock..",
                        "ch.sghaier.mystocky.domain.stock.dto..")
                .check(IMPORTER.importPackages("ch.sghaier.mystocky"));
    }

    @Test
    void stockControllerCallsUseCaseWithoutJpaDependencies() {
        classes().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.StockController")
                .should().dependOnClassesThat()
                .haveFullyQualifiedName("ch.sghaier.mystocky.stock.application.StockCommandUseCase")
                .check(IMPORTER.importPackages("ch.sghaier.mystocky"));

        noClasses().that().haveFullyQualifiedName("ch.sghaier.mystocky.controllers.StockController")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "ch.sghaier.mystocky.domain.jparepo..",
                        "ch.sghaier.mystocky.domain.entity..",
                        "ch.sghaier.mystocky.stock.internal..")
                .check(IMPORTER.importPackages("ch.sghaier.mystocky"));
    }

    @Test
    void jpaTypesAreConfinedToInfrastructureAdapters() {
        noClasses().that().resideInAnyPackage(
                        "ch.sghaier.mystocky.stock.application..",
                        "ch.sghaier.mystocky.stock.api..")
                .should().dependOnClassesThat().resideInAnyPackage(
                        "ch.sghaier.mystocky.domain.entity..",
                        "ch.sghaier.mystocky.domain.jparepo..",
                        "org.springframework.data..")
                .check(IMPORTER.importPackages("ch.sghaier.mystocky"));
    }
}
