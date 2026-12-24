package ch.sghaier.mystocky.services.pos;

import ch.sghaier.mystocky.dto.pos.CashReconciliationDTO;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionEventJpa;
import ch.sghaier.mystocky.domain.entity.AgentDailySessionJpa;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class CashReconciliationEngine {

    public record ExpectedCashResult(double expected, CashReconciliationDTO.CashReconciliationBreakdown breakdown) {}

    public ExpectedCashResult computeExpected(AgentDailySessionJpa session, List<AgentDailySessionEventJpa> events) {
        double opening = safeDouble(session.getOpeningCash());
        double revenue = safeDouble(session.getTotalRevenue());
        double returns = safeDouble(session.getTotalReturnAmount());
        double withdrawals = 0;
        double deposits = 0;

        for (AgentDailySessionEventJpa e : events) {
            if ("CASH_OUT".equals(e.getEventType()) || "WITHDRAWAL".equals(e.getEventType())) {
                withdrawals += safeDouble(e.getAmount());
            }
            if ("DEPOSIT".equals(e.getEventType())) {
                deposits += safeDouble(e.getAmount());
            }
        }

        double expected = opening + revenue - returns - withdrawals - deposits;

        CashReconciliationDTO.CashReconciliationBreakdown breakdown =
                CashReconciliationDTO.CashReconciliationBreakdown.builder()
                        .openingCash(opening)
                        .salesCash(revenue)
                        .refunds(returns)
                        .withdrawals(withdrawals)
                        .deposits(deposits)
                        .build();

        return new ExpectedCashResult(Math.round(expected * 100.0) / 100.0, breakdown);
    }

    public String computeCashStatus(double declared, double expected) {
        if (declared == 0) return "UNVERIFIED";
        double diff = declared - expected;
        if (Math.abs(diff) < 0.01) return "BALANCED";
        if (diff > 0) return "SURPLUS";
        return "SHORTAGE";
    }

    public double computeDifference(double declared, double expected) {
        if (declared == 0) return 0;
        return Math.round((declared - expected) * 100.0) / 100.0;
    }

    private static double safeDouble(Double value) {
        return value != null ? value : 0.0;
    }
}
