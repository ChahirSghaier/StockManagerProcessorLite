package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.services.DailyFactService;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDate;

@Service
@RequiredArgsConstructor
public class SessionSchedulerService {

    private static final Logger log = LoggerFactory.getLogger(SessionSchedulerService.class);

    private final AgentDailySessionService sessionService;
    private final DailyFactService dailyFactService;

    @Scheduled(cron = "0 5 0 * * *")
    public void autoPrepareSessions() {
        LocalDate today = LocalDate.now();
        log.info("[Scheduled] Auto-prepare sessions for {}", today);
        try {
            int created = sessionService.prepareDailySessions(today);
            log.info("[Scheduled] Auto-prepare done: {} sessions created for {}", created, today);
        } catch (Exception e) {
            log.error("[Scheduled] Auto-prepare failed for {}", today, e);
        }
    }

    @Scheduled(cron = "0 30 17 * * *")
    public void autoCloseSessions() {
        LocalDate today = LocalDate.now();
        log.info("[Scheduled] Auto-close sessions for {}", today);
        try {
            int processed = sessionService.closeDailySessionsAutomatically(today);
            if (processed > 0) {
                dailyFactService.buildDailyFacts(today);
                log.info("[Scheduled] Auto-close done: {} sessions processed, facts rebuilt for {}", processed, today);
            } else {
                log.info("[Scheduled] Auto-close done: no sessions to close for {}", today);
            }
        } catch (Exception e) {
            log.error("[Scheduled] Auto-close failed for {}", today, e);
        }
    }
}
