package ch.sghaier.mystocky.schedule;

import ch.sghaier.mystocky.services.produit.StockReconciliationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class ReconciliationScheduler {

    private final StockReconciliationService reconciliationService;

    @Scheduled(cron = "0 0 2 * * *", zone = "Africa/Tunis")
    public void scheduledReconciliation() {
        log.info("Starting scheduled stock reconciliation (daily)");
        var report = reconciliationService.reconcileAndHeal();
        if (report.driftsFound() > 0) {
            log.warn("Scheduled reconciliation: {} drifts found, {} auto-healed",
                    report.driftsFound(), report.autoHealed());
        } else {
            log.info("Scheduled reconciliation: clean — {} balances checked", report.totalBalancesChecked());
        }
    }
}
