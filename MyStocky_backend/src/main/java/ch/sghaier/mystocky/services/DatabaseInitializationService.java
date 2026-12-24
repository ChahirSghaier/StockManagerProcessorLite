package ch.sghaier.mystocky.services;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.sql.Connection;

@Service
public class DatabaseInitializationService {

    private static final Logger logger = LoggerFactory.getLogger(DatabaseInitializationService.class);

    private final DataSource dataSource;

    private static final String DATABASE_NAME = "smplite_db";

    public DatabaseInitializationService(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public void initializeDatabase() {
        try {
            logger.info("Initializing database: {}", DATABASE_NAME);

            try (Connection conn = dataSource.getConnection()) {
                logger.info("Database URL: {}", conn.getMetaData().getURL());
                logger.info("Database {} initialized successfully", DATABASE_NAME);
            }
        } catch (Exception e) {
            logger.error("Failed to initialize database: {}", DATABASE_NAME, e);
            throw new RuntimeException("Database initialization failed", e);
        }
    }

    public boolean databaseExists() {
        try (Connection conn = dataSource.getConnection()) {
            return !conn.isClosed();
        } catch (Exception e) {
            logger.error("Failed to check database existence", e);
            return false;
        }
    }

    public String getDatabaseName() {
        return DATABASE_NAME;
    }
}
