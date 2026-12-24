package ch.sghaier.mystocky.services.database;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;

@Component
public class V2_CreateCurrentSchemaMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 2;
    }

    @Override
    public String description() {
        return "Create bootstrap tables and indexes from schema.sql";
    }

    @Override
    public void migrate(Connection connection) {
        ScriptUtils.executeSqlScript(
                connection,
                new EncodedResource(new ClassPathResource("schema.sql"), StandardCharsets.UTF_8)
        );
    }
}
