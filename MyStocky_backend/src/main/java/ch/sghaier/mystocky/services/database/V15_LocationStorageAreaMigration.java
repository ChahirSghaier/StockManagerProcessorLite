package ch.sghaier.mystocky.services.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * V15 : Crée les STORAGE_AREA sous les DEPARTMENT existants et migre
 * les stock_balances depuis MAGASIN vers les STORAGE_AREA appropriés.
 *
 * Stratégie :
 *   1. Créer RAYON-BOISSONS (child de MAGASIN_BOISSONS, STORAGE_AREA)
 *   2. Créer RAYON-ELECTRO (child de MAGASIN_ELECTROMENAGER, STORAGE_AREA)
 *   3. Pour chaque stock_balance sur MAGASIN :
 *      a. Créer un mouvement TRANSFER MAGASIN → STORAGE_AREA cible
 *      b. Mettre à jour la balance vers le STORAGE_AREA
 *
 * Les mouvements TRANSFER sont les seuls reconnus par
 * StockConsistencyChecker.computeExpectedBalances(), donc
 * StockBalanceRebuildService.rebuildAll() produira le même résultat.
 *
 * Règle de mapping : les produits dont le nom contient des mots-clés
 * boissons (cola, eau, jus, café, thé, soda, boisson) → RAYON-BOISSONS,
 * les autres → RAYON-ELECTRO. Aucune modification de S16/S17/S18/S19.1.
 */
@Component
public class V15_LocationStorageAreaMigration implements SQLiteSchemaMigration {

    private static final Logger log = LoggerFactory.getLogger(V15_LocationStorageAreaMigration.class);

    private static final String RAYON_BOISSONS_CODE = "RAYON-BOISSONS";
    private static final String RAYON_ELECTRO_CODE = "RAYON-ELECTRO";
    private static final String MAGASIN_CODE = "MAGASIN";
    private static final String MAGASIN_BOISSONS_CODE = "MAGASIN_BOISSONS";
    private static final String MAGASIN_ELECTROMENAGER_CODE = "MAGASIN_ELECTROMENAGER";

    private static final List<String> BOISSONS_KEYWORDS = List.of(
            "cola", "eau", "jus", "cafe", "the", "soda", "boisson",
            "café", "thé", "pepsi", "fanta", "sprite", "orangina"
    );

    @Override
    public int version() {
        return 15;
    }

    @Override
    public String description() {
        return "Create STORAGE_AREA locations and migrate stock balances from ROOT to STORAGE_AREA";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        if (!SQLiteSchemaSupport.tableExists(connection, "stock_locations")) {
            log.warn("V15: stock_locations table not found, skipping migration");
            return;
        }
        if (!SQLiteSchemaSupport.tableExists(connection, "stock_balances")) {
            log.warn("V15: stock_balances table not found, skipping migration");
            return;
        }

        String magasinId = findLocationIdByCode(connection, MAGASIN_CODE);
        if (magasinId == null) {
            log.warn("V15: MAGASIN location not found, skipping migration");
            return;
        }

        String magasinBoissonsId = findLocationIdByCode(connection, MAGASIN_BOISSONS_CODE);
        String magasinElectroId = findLocationIdByCode(connection, MAGASIN_ELECTROMENAGER_CODE);

        if (magasinBoissonsId == null) {
            log.warn("V15: MAGASIN_BOISSONS not found, cannot create RAYON-BOISSONS");
            return;
        }
        if (magasinElectroId == null) {
            log.warn("V15: MAGASIN_ELECTROMENAGER not found, cannot create RAYON-ELECTRO");
            return;
        }

        String rayonBoissonsId = ensureStorageArea(connection, RAYON_BOISSONS_CODE, "Rayon Boissons", magasinBoissonsId);
        String rayonElectroId = ensureStorageArea(connection, RAYON_ELECTRO_CODE, "Rayon Électroménager", magasinElectroId);

        List<BalanceToMigrate> balances = loadBalancesOnLocation(connection, magasinId);
        if (balances.isEmpty()) {
            log.info("V15: No stock balances on MAGASIN to migrate");
            return;
        }

        int migrated = 0;
        for (BalanceToMigrate balance : balances) {
            String targetCode = resolveTargetStorageArea(connection, balance.productId);
            String targetId = targetCode.equals(RAYON_BOISSONS_CODE) ? rayonBoissonsId : rayonElectroId;

            createTransferMovement(connection, balance, magasinId, targetId, targetCode);
            updateBalanceLocation(connection, balance.balanceId, targetId);
            migrated++;
        }

        log.info("V15: Migrated {} stock balances from MAGASIN to STORAGE_AREA", migrated);
    }

    private String ensureStorageArea(Connection connection, String code, String label, String parentId) throws Exception {
        String existingId = findLocationIdByCode(connection, code);
        if (existingId != null) {
            return existingId;
        }

        String id = UUID.randomUUID().toString();
        try (PreparedStatement ps = connection.prepareStatement(
                "INSERT INTO stock_locations (id, code, label, type, kind, active, display_order, parent_id, created_at, updated_at) "
                        + "VALUES (?, ?, ?, 'STORE', 'STORAGE_AREA', 1, NULL, ?, datetime('now'), datetime('now'))")) {
            ps.setString(1, id);
            ps.setString(2, code);
            ps.setString(3, label);
            ps.setString(4, parentId);
            ps.executeUpdate();
        }

        log.info("V15: Created STORAGE_AREA {} (id={}) under parent {}", code, id, parentId);
        return id;
    }

    private String resolveTargetStorageArea(Connection connection, String productId) throws Exception {
        try (PreparedStatement ps = connection.prepareStatement(
                "SELECT p.nom, p.description FROM products p WHERE p.id = ?")) {
            ps.setString(1, productId);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    String nom = rs.getString("nom");
                    String description = rs.getString("description");
                    if (containsBoissonKeyword(nom) || containsBoissonKeyword(description)) {
                        return RAYON_BOISSONS_CODE;
                    }
                }
            }
        }
        return RAYON_ELECTRO_CODE;
    }

    private boolean containsBoissonKeyword(String text) {
        if (text == null) return false;
        String lower = text.toLowerCase();
        return BOISSONS_KEYWORDS.stream().anyMatch(lower::contains);
    }

    private void createTransferMovement(Connection connection, BalanceToMigrate balance,
                                         String fromLocationId, String toLocationId,
                                         String toLocationCode) throws Exception {
        String movementId = UUID.randomUUID().toString();
        String idempotencyKey = "V15-TRANSFER:" + balance.productId + ":" + toLocationCode;
        String originId = UUID.randomUUID().toString();

        try (PreparedStatement ps = connection.prepareStatement(
                "INSERT INTO stock_movements "
                        + "(id, product_id, sku, unite, unit_code, from_location_id, to_location_id, "
                        + " quantite, type, origin, origin_type, origin_id, idempotency_key, timestamp, notes) "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'TRANSFER', 'V15_MIGRATION', 'STOCK_TRANSFER', ?, ?, datetime('now'), ?)")) {
            ps.setString(1, movementId);
            ps.setString(2, balance.productId);
            ps.setString(3, balance.sku);
            ps.setString(4, balance.baseUnit);
            ps.setString(5, balance.baseUnit);
            ps.setString(6, fromLocationId);
            ps.setString(7, toLocationId);
            ps.setDouble(8, balance.currentQuantity);
            ps.setString(9, originId);
            ps.setString(10, idempotencyKey);
            ps.setString(11, "V15: Migrate stock from MAGASIN to " + toLocationCode);
            ps.executeUpdate();
        }

        log.debug("V15: Created TRANSFER movement for product {} : {} {} → {}",
                balance.productId, balance.currentQuantity, balance.baseUnit, toLocationCode);
    }

    private void updateBalanceLocation(Connection connection, long balanceId, String newLocationId) throws Exception {
        try (PreparedStatement ps = connection.prepareStatement(
                "UPDATE stock_balances SET location_id = ?, updated_at = datetime('now') WHERE id = ?")) {
            ps.setString(1, newLocationId);
            ps.setLong(2, balanceId);
            ps.executeUpdate();
        }
    }

    private String findLocationIdByCode(Connection connection, String code) throws Exception {
        try (PreparedStatement ps = connection.prepareStatement(
                "SELECT id FROM stock_locations WHERE code = ? LIMIT 1")) {
            ps.setString(1, code);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? rs.getString("id") : null;
            }
        }
    }

    private List<BalanceToMigrate> loadBalancesOnLocation(Connection connection, String locationId) throws Exception {
        List<BalanceToMigrate> balances = new ArrayList<>();
        try (PreparedStatement ps = connection.prepareStatement(
                "SELECT b.id, b.product_id, b.current_quantity, b.base_unit, p.sku "
                        + "FROM stock_balances b JOIN products p ON b.product_id = p.id "
                        + "WHERE b.location_id = ? AND b.current_quantity > 0")) {
            ps.setString(1, locationId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    balances.add(new BalanceToMigrate(
                            rs.getLong("id"),
                            rs.getString("product_id"),
                            rs.getDouble("current_quantity"),
                            rs.getString("base_unit"),
                            rs.getString("sku")
                    ));
                }
            }
        }
        return balances;
    }

    private static final class BalanceToMigrate {
        final long balanceId;
        final String productId;
        final double currentQuantity;
        final String baseUnit;
        final String sku;

        BalanceToMigrate(long balanceId, String productId, double currentQuantity, String baseUnit, String sku) {
            this.balanceId = balanceId;
            this.productId = productId;
            this.currentQuantity = currentQuantity;
            this.baseUnit = baseUnit;
            this.sku = sku;
        }
    }
}
