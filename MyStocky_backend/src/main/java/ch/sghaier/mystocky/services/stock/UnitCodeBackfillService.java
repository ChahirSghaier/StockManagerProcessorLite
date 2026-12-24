package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.entities.stock.UnitCode;
import ch.sghaier.mystocky.exception.UnknownUnitException;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.utilities.UnitNormalizer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class UnitCodeBackfillService {

    private final JpaStockMovementRepository stockMovementRepo;

    private static final int CHUNK_SIZE = 500;

    public BackfillResult dryRun() {
        BackfillResult result = new BackfillResult(true);
        processMovements(result, true);
        log.info("Backfill dry-run complete: {}", result.summary());
        return result;
    }

    @Transactional
    public BackfillResult execute() {
        BackfillResult result = new BackfillResult(false);
        processMovements(result, false);
        log.info("Backfill execute complete: {}", result.summary());
        return result;
    }

    private void processMovements(BackfillResult result, boolean dryRun) {
        List<StockMovementJpa> all = stockMovementRepo.findAll();
        result.movementTotal = all.size();
        List<StockMovementJpa> toUpdate = new ArrayList<>();
        for (StockMovementJpa m : all) {
            if (m.getUnitCode() != null) {
                result.movementAlreadyOk++;
                continue;
            }
            try {
                UnitCode code = UnitNormalizer.normalizeToCode(m.getUnite());
                result.movementUpdated++;
                if (!dryRun) {
                    m.setUnitCode(code.name());
                    toUpdate.add(m);
                }
            } catch (UnknownUnitException e) {
                result.unknownUnits.add("StockMovement id=" + m.getId()
                        + " product=" + m.getProductId()
                        + " unite='" + m.getUnite() + "'");
            }
        }
        if (!dryRun && !toUpdate.isEmpty()) {
            for (int i = 0; i < toUpdate.size(); i += CHUNK_SIZE) {
                int end = Math.min(i + CHUNK_SIZE, toUpdate.size());
                stockMovementRepo.saveAll(toUpdate.subList(i, end));
                log.debug("Saved movements chunk [{}, {})", i, end);
            }
            result.movementWritten = toUpdate.size();
        }
    }

    public static class BackfillResult {
        private final boolean dryRun;
        private int movementTotal;
        private int movementAlreadyOk;
        private int movementUpdated;
        private int movementWritten;
        private final List<String> unknownUnits = new ArrayList<>();

        BackfillResult(boolean dryRun) { this.dryRun = dryRun; }

        public boolean isDryRun() { return dryRun; }
        public int getMovementTotal() { return movementTotal; }
        public int getMovementAlreadyOk() { return movementAlreadyOk; }
        public int getMovementUpdated() { return movementUpdated; }
        public int getMovementWritten() { return movementWritten; }
        public int getUnknown() { return unknownUnits.size(); }
        public List<String> getUnknownUnits() { return unknownUnits; }

        public double movementCoverage() {
            if (movementTotal == 0) return 100.0;
            return Math.round((1.0 - (double) movementUpdated / movementTotal) * 1000.0) / 10.0;
        }

        public String summary() {
            return String.format(
                    "dryRun=%s movements: %d total, %d already ok, %d to update, %d written, %.1f%% coverage | unknown=%d",
                    dryRun,
                    movementTotal, movementAlreadyOk, movementUpdated, movementWritten, movementCoverage(),
                    unknownUnits.size());
        }
    }
}
