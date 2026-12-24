package ch.sghaier.mystocky.config;

import org.springframework.beans.BeansException;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Set;

@Configuration
public class DatabaseMigrationDependencyConfiguration {

    private static final String MIGRATION_INITIALIZER_BEAN = "sqliteSchemaMigrationInitializer";

    @Bean
    static BeanFactoryPostProcessor sqliteMigrationBeforeJpa() {
        return beanFactory -> addDependsOn(beanFactory, "entityManagerFactory");
    }

    private static void addDependsOn(ConfigurableListableBeanFactory beanFactory, String beanName) throws BeansException {
        if (!beanFactory.containsBeanDefinition(beanName)) {
            return;
        }

        BeanDefinition definition = beanFactory.getBeanDefinition(beanName);
        Set<String> dependsOn = new LinkedHashSet<>();
        String[] existing = definition.getDependsOn();
        if (existing != null) {
            dependsOn.addAll(Arrays.asList(existing));
        }
        dependsOn.add(MIGRATION_INITIALIZER_BEAN);
        definition.setDependsOn(dependsOn.toArray(String[]::new));
    }
}
