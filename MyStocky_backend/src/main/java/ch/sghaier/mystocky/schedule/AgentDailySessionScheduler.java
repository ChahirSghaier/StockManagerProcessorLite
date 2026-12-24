package ch.sghaier.mystocky.schedule;

import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

@Component
@RequiredArgsConstructor
@Slf4j
public class AgentDailySessionScheduler {

    private final AgentDailySessionService sessionService;

    @Scheduled(cron = "0 30 7 * * *", zone = "Africa/Tunis")
    public void prepareWorkdaySessions() {
        int created = sessionService.prepareDailySessions(LocalDate.now());
        log.info("Preparation journaliere sessions agents terminee : created={}", created);
    }

    @Scheduled(cron = "0 30 17 * * *", zone = "Africa/Tunis")
    public void closeWorkdaySessions() {
        int processed = sessionService.closeDailySessionsAutomatically(LocalDate.now());
        log.info("Cloture journaliere sessions agents terminee : processed={}", processed);
    }
}
