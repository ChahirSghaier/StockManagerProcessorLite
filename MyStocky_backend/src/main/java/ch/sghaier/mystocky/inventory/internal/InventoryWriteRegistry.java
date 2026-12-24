package ch.sghaier.mystocky.inventory.internal;

import java.util.LinkedHashMap;
import java.util.Map;

import static ch.sghaier.mystocky.inventory.internal.WritePathCategory.*;

public class InventoryWriteRegistry {

    private static final Map<String, WritePathCategory> ENTRIES = new LinkedHashMap<>();

    static {
        register(COMMAND_WRITE,
            "StockCommandService.initStock",
            "StockCommandService.adjustStock",
            "StockCommandService.applyStockDeltaBatch",
            "StockCommandService.decrementStock",
            "StockCommandService.decrementStockBatch",
            "InventoryStockWritePortAdapter.recordReceipt",
            "InventoryMovementWritePortAdapter.writeOut",
            "InventoryMovementWritePortAdapter.writeIn",
            "InventoryReturnStockPortAdapter.writeIn",
            "InventoryReturnStockPortAdapter.writeOut",
            "InventorySalesPortAdapter.writeOut",
            "InventorySalesPortAdapter.consume",
            "ReservationWriteObserverAdapter.reservationConsumed",
            "InventoryApplicationService.*");

        register(LEGACY_WRITE,
            "StockWriteService.writeStockChange",
            "StockWriteService.updateBalance",
            "StockWriteService.logMovementOnly",
            "StockBalanceService.applyDelta");

        register(MIGRATION_WRITE,
            "StockBalanceRebuildService.rebuildAll",
            "StockBalanceRebuildService.rebuildProduct",
            "StockBalanceRebuildService.rebuildLocation",
            "LocationMergeMigrationService.moveBalances",
            "UnitCodeBackfillService.backfill");

        register(FORBIDDEN_WRITE,
            "JpaStockBalanceRepository.save",
            "JpaStockBalanceRepository.saveAll",
            "JpaStockBalanceRepository.delete",
            "JpaStockBalanceRepository.deleteAll",
            "JpaStockBalanceRepository.deleteByProduct_Id");
    }

    private static void register(WritePathCategory category, String... entries) {
        for (String entry : entries) {
            ENTRIES.put(entry, category);
        }
    }

    public static WritePathCategory classify(String className, String methodName) {
        String exact = className + "." + methodName;
        WritePathCategory cat = ENTRIES.get(exact);
        if (cat != null) return cat;

        String wildcard = className + ".*";
        cat = ENTRIES.get(wildcard);
        if (cat != null) return cat;

        return WritePathCategory.UNKNOWN_WRITE;
    }

    public static Map<String, WritePathCategory> getAllEntries() {
        return new LinkedHashMap<>(ENTRIES);
    }
}
