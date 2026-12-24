package ch.sghaier.mystocky.services.database;

import ch.sghaier.mystocky.utilities.UnitNormalizer;
import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * V7 : normalise les unités persistées à leur forme canonique (UnitNormalizer) et
 * fusionne les doublons "piece"/"PIECE" créés par les écritures non normalisées.
 */
@Component
public class V7_NormalizeUnitValuesMigration implements SQLiteSchemaMigration {

    @Override
    public int version() {
        return 7;
    }

    @Override
    public String description() {
        return "Normalize persisted unit values to canonical lowercase form and merge case-duplicate stock balances";
    }

    @Override
    public void migrate(Connection connection) throws Exception {
        normalizeStockMovements(connection);
        normalizeProductsBaseUnit(connection);
        normalizeProductUnits(connection);
        normalizeUnitConversionRules(connection);
        normalizeUnitThresholds(connection);
        normalizeAndMergeStockBalances(connection);
    }

    private void normalizeStockMovements(Connection connection) throws Exception {
        try (Statement select = connection.createStatement();
             ResultSet rs = select.executeQuery("select id, unite from stock_movements")) {
            List<String> ids = new ArrayList<>();
            List<String> units = new ArrayList<>();
            while (rs.next()) {
                ids.add(rs.getString("id"));
                units.add(rs.getString("unite"));
            }
            try (PreparedStatement update = connection.prepareStatement(
                    "update stock_movements set unite = ? where id = ?")) {
                for (int i = 0; i < ids.size(); i++) {
                    update.setString(1, UnitNormalizer.normalize(units.get(i)));
                    update.setString(2, ids.get(i));
                    update.addBatch();
                }
                update.executeBatch();
            }
        }
    }

    private void normalizeProductsBaseUnit(Connection connection) throws Exception {
        try (Statement select = connection.createStatement();
             ResultSet rs = select.executeQuery("select id, base_unit from products where base_unit is not null")) {
            List<String> ids = new ArrayList<>();
            List<String> units = new ArrayList<>();
            while (rs.next()) {
                ids.add(rs.getString("id"));
                units.add(rs.getString("base_unit"));
            }
            try (PreparedStatement update = connection.prepareStatement(
                    "update products set base_unit = ? where id = ?")) {
                for (int i = 0; i < ids.size(); i++) {
                    update.setString(1, UnitNormalizer.normalize(units.get(i)));
                    update.setString(2, ids.get(i));
                    update.addBatch();
                }
                update.executeBatch();
            }
        }
    }

    private void normalizeProductUnits(Connection connection) throws Exception {
        try (Statement select = connection.createStatement();
             ResultSet rs = select.executeQuery("select id, unit_name from product_units where unit_name is not null")) {
            List<Long> ids = new ArrayList<>();
            List<String> units = new ArrayList<>();
            while (rs.next()) {
                ids.add(rs.getLong("id"));
                units.add(rs.getString("unit_name"));
            }
            try (PreparedStatement update = connection.prepareStatement(
                    "update product_units set unit_name = ? where id = ?")) {
                for (int i = 0; i < ids.size(); i++) {
                    update.setString(1, UnitNormalizer.normalize(units.get(i)));
                    update.setLong(2, ids.get(i));
                    update.addBatch();
                }
                update.executeBatch();
            }
        }
    }

    private void normalizeUnitConversionRules(Connection connection) throws Exception {
        try (Statement select = connection.createStatement();
             ResultSet rs = select.executeQuery("select id, from_unit, to_unit from unit_conversion_rules")) {
            List<Long> ids = new ArrayList<>();
            List<String> fromUnits = new ArrayList<>();
            List<String> toUnits = new ArrayList<>();
            while (rs.next()) {
                ids.add(rs.getLong("id"));
                fromUnits.add(rs.getString("from_unit"));
                toUnits.add(rs.getString("to_unit"));
            }
            try (PreparedStatement update = connection.prepareStatement(
                    "update unit_conversion_rules set from_unit = ?, to_unit = ? where id = ?")) {
                for (int i = 0; i < ids.size(); i++) {
                    update.setString(1, UnitNormalizer.normalize(fromUnits.get(i)));
                    update.setString(2, UnitNormalizer.normalize(toUnits.get(i)));
                    update.setLong(3, ids.get(i));
                    update.addBatch();
                }
                update.executeBatch();
            }
        }
    }

    private void normalizeUnitThresholds(Connection connection) throws Exception {
        List<ThresholdRow> rows = new ArrayList<>();
        try (Statement select = connection.createStatement();
             ResultSet rs = select.executeQuery("select product_id, unit, quantite_min, quantite_max, notes from product_unit_thresholds")) {
            while (rs.next()) {
                rows.add(new ThresholdRow(
                        rs.getString("product_id"),
                        rs.getString("unit"),
                        rs.getObject("quantite_min") == null ? null : rs.getBigDecimal("quantite_min"),
                        rs.getObject("quantite_max") == null ? null : rs.getBigDecimal("quantite_max"),
                        rs.getString("notes")
                ));
            }
        }
        if (rows.isEmpty()) {
            return;
        }

        Map<String, ThresholdRow> keepByKey = new LinkedHashMap<>();
        List<ThresholdRow> duplicates = new ArrayList<>();
        for (ThresholdRow row : rows) {
            String normalized = UnitNormalizer.normalize(row.unit);
            String key = row.productId + "\u0000" + normalized;
            ThresholdRow kept = keepByKey.get(key);
            if (kept == null) {
                keepByKey.put(key, new ThresholdRow(row.productId, normalized, row.min, row.max, row.notes));
            } else {
                if (kept.min == null && row.min != null) {
                    kept.min = row.min;
                }
                if (kept.max == null && row.max != null) {
                    kept.max = row.max;
                }
                if (kept.notes == null && row.notes != null) {
                    kept.notes = row.notes;
                }
                duplicates.add(row);
            }
        }

        try (PreparedStatement delete = connection.prepareStatement(
                "delete from product_unit_thresholds where product_id = ? and unit = ?")) {
            for (ThresholdRow dup : duplicates) {
                delete.setString(1, dup.productId);
                delete.setString(2, dup.unit);
                delete.addBatch();
            }
            delete.executeBatch();
        }

        try (PreparedStatement update = connection.prepareStatement(
                "update product_unit_thresholds set unit = ?, quantite_min = ?, quantite_max = ?, notes = ? "
                        + "where product_id = ? and unit = ?")) {
            for (ThresholdRow kept : keepByKey.values()) {
                update.setString(1, kept.unit);
                if (kept.min != null) {
                    update.setBigDecimal(2, kept.min);
                } else {
                    update.setNull(2, java.sql.Types.DECIMAL);
                }
                if (kept.max != null) {
                    update.setBigDecimal(3, kept.max);
                } else {
                    update.setNull(3, java.sql.Types.DECIMAL);
                }
                update.setString(4, kept.notes);
                update.setString(5, kept.productId);
                update.setString(6, kept.unit);
                update.addBatch();
            }
            update.executeBatch();
        }
    }

    private void normalizeAndMergeStockBalances(Connection connection) throws Exception {
        List<BalanceRow> rows = loadBalances(connection);
        if (rows.isEmpty()) {
            return;
        }

        Map<String, BalanceRow> keepByKey = new LinkedHashMap<>();
        for (BalanceRow row : rows) {
            String normalized = UnitNormalizer.normalize(row.unit);
            String key = row.productId + "\u0000" + row.locationId + "\u0000" + normalized;
            BalanceRow kept = keepByKey.get(key);
            if (kept == null) {
                keepByKey.put(key, new BalanceRow(row.id, row.productId, row.locationId, normalized,
                        row.currentQuantity, row.reservedQuantity));
            } else {
                kept.currentQuantity += row.currentQuantity;
                if (row.reservedQuantity != null) {
                    kept.reservedQuantity = (kept.reservedQuantity == null ? 0.0 : kept.reservedQuantity) + row.reservedQuantity;
                }
            }
        }

        try (PreparedStatement delete = connection.prepareStatement(
                "delete from stock_balances where id = ?")) {
            for (BalanceRow row : rows) {
                String key = row.productId + "\u0000" + row.locationId + "\u0000" + UnitNormalizer.normalize(row.unit);
                BalanceRow kept = keepByKey.get(key);
                if (kept != null && kept.id != row.id) {
                    delete.setLong(1, row.id);
                    delete.addBatch();
                }
            }
            delete.executeBatch();
        }

        try (PreparedStatement update = connection.prepareStatement(
                "update stock_balances set commercial_unit = ?, current_quantity = ?, reserved_quantity = ? where id = ?")) {
            for (BalanceRow kept : keepByKey.values()) {
                update.setString(1, kept.unit);
                update.setDouble(2, kept.currentQuantity);
                if (kept.reservedQuantity != null) {
                    update.setDouble(3, kept.reservedQuantity);
                } else {
                    update.setNull(3, java.sql.Types.DOUBLE);
                }
                update.setLong(4, kept.id);
                update.addBatch();
            }
            update.executeBatch();
        }
    }

    private List<BalanceRow> loadBalances(Connection connection) throws Exception {
        List<BalanceRow> rows = new ArrayList<>();
        try (Statement select = connection.createStatement();
             ResultSet rs = select.executeQuery(
                     "select id, product_id, location_id, commercial_unit, current_quantity, reserved_quantity from stock_balances")) {
            while (rs.next()) {
                rows.add(new BalanceRow(
                        rs.getLong("id"),
                        rs.getString("product_id"),
                        rs.getString("location_id"),
                        rs.getString("commercial_unit"),
                        rs.getDouble("current_quantity"),
                        rs.getObject("reserved_quantity") == null ? null : rs.getDouble("reserved_quantity")
                ));
            }
        }
        return rows;
    }

    private static final class ThresholdRow {
        final String productId;
        String unit;
        java.math.BigDecimal min;
        java.math.BigDecimal max;
        String notes;

        ThresholdRow(String productId, String unit, java.math.BigDecimal min,
                     java.math.BigDecimal max, String notes) {
            this.productId = productId;
            this.unit = unit;
            this.min = min;
            this.max = max;
            this.notes = notes;
        }
    }

    private static final class BalanceRow {
        final long id;
        final String productId;
        final String locationId;
        String unit;
        double currentQuantity;
        Double reservedQuantity;

        BalanceRow(long id, String productId, String locationId, String unit,
                   double currentQuantity, Double reservedQuantity) {
            this.id = id;
            this.productId = productId;
            this.locationId = locationId;
            this.unit = unit;
            this.currentQuantity = currentQuantity;
            this.reservedQuantity = reservedQuantity;
        }
    }
}