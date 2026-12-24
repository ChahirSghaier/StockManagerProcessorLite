package ch.sghaier.mystocky.pricing.application;

import ch.sghaier.mystocky.controllers.MoneyV2ProductPricingController;
import ch.sghaier.mystocky.pricing.api.MoneyV2ProductPricingPort;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchRule;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.Arrays;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MoneyV2ProductPricingArchitectureTest {
    @Test
    void applicationContractsHaveNoHttpOrJpaDependencies() {
        var applicationTypes = new ClassFileImporter()
                .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importClasses(MoneyV2ProductPricingCommand.class, MoneyV2ProductPricingResult.class,
                        MoneyV2ProductPricingUseCase.class, MoneyV2ProductPricingPort.class);

        ArchRule independent = noClasses().should().dependOnClassesThat().resideInAnyPackage(
                "..controllers..", "..dto..", "..domain.entity..", "..domain.jparepo..",
                "..internal.persistence..", "org.springframework.web..");
        independent.check(applicationTypes);
    }

    @Test
    void controllerDependsOnUseCaseAndHasNoLegacyServiceOrJpaRepositoryField() {
        Field[] fields = MoneyV2ProductPricingController.class.getDeclaredFields();
        assertTrue(Arrays.stream(fields).anyMatch(field ->
                field.getType().equals(MoneyV2ProductPricingUseCase.class)));
        assertFalse(Arrays.stream(fields).anyMatch(field -> {
            String type = field.getType().getName();
            return type.contains("MoneyV2ProductPricingService")
                    || type.contains("JpaProductRepository")
                    || type.contains("ProductJpa");
        }));
    }
}
