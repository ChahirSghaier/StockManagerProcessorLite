package ch.sghaier.mystocky.inventory.internal;

import org.springframework.stereotype.Component;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class CooldownController {

    private final ConcurrentHashMap<StateMachineState, Instant> cooldowns = new ConcurrentHashMap<>();

    public boolean isInCooldown(StateMachineState state) {
        Instant expiry = cooldowns.get(state);
        if (expiry == null) return false;
        if (Instant.now().isBefore(expiry)) return true;
        cooldowns.remove(state);
        return false;
    }

    public Duration remaining(StateMachineState state) {
        Instant expiry = cooldowns.get(state);
        if (expiry == null) return Duration.ZERO;
        Duration rem = Duration.between(Instant.now(), expiry);
        return rem.isNegative() ? Duration.ZERO : rem;
    }

    public void startCooldown(StateMachineState state, long durationMinutes) {
        cooldowns.put(state, Instant.now().plus(Duration.ofMinutes(durationMinutes)));
    }

    public void clearCooldown(StateMachineState state) {
        cooldowns.remove(state);
    }

    public Map<StateMachineState, Long> getActiveCooldowns() {
        Map<StateMachineState, Long> result = new ConcurrentHashMap<>();
        for (Map.Entry<StateMachineState, Instant> entry : cooldowns.entrySet()) {
            long remaining = remaining(entry.getKey()).getSeconds();
            if (remaining > 0) {
                result.put(entry.getKey(), remaining);
            }
        }
        return result;
    }
}
