package ch.sghaier.mystocky.arbitration.setup;

import ch.sghaier.mystocky.arbitration.IntentDecision;
import ch.sghaier.mystocky.arbitration.PriorityClass;
import ch.sghaier.mystocky.dto.setup.SetupAdminRequest;
import ch.sghaier.mystocky.dto.setup.SetupBusinessRequest;
import ch.sghaier.mystocky.dto.setup.SetupCompanyRequest;
import ch.sghaier.mystocky.dto.setup.SetupLocationRequest;
import ch.sghaier.mystocky.dto.setup.SetupOperationsRequest;
import ch.sghaier.mystocky.dto.setup.SetupPrinterRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.SneakyThrows;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class SetupIntentFactory {

    private final ObjectMapper objectMapper;

    @SneakyThrows
    public IntentDecision systemInit() {
        return new IntentDecision(
                UUID.randomUUID().toString(),
                "SYSTEM_INIT",
                "system:bootstrap",
                LocalDateTime.now(),
                "bootstrap:" + UUID.randomUUID(),
                PriorityClass.P0_HARD_COMMIT,
                "system:bootstrap",
                List.of("system:bootstrap"),
                "{\"event\":\"system_bootstrap\"}",
                List.of()
        );
    }

    @SneakyThrows
    public IntentDecision fromCompanySetup(SetupCompanyRequest request) {
        String payload = objectMapper.writeValueAsString(request);
        String entityId = request.getCompanyName() != null ? "company:" + request.getCompanyName().trim() : "company:unknown";
        return new IntentDecision(
                UUID.randomUUID().toString(),
                "COMPANY_INIT",
                entityId,
                LocalDateTime.now(),
                "bootstrap:" + entityId,
                PriorityClass.P0_HARD_COMMIT,
                "system:bootstrap",
                List.of("system:bootstrap"),
                payload,
                List.of()
        );
    }

    @SneakyThrows
    public IntentDecision fromAdminSetup(SetupAdminRequest request) {
        String payload = objectMapper.writeValueAsString(request);
        return new IntentDecision(
                UUID.randomUUID().toString(),
                "COMPANY_INIT",
                "admin:" + request.getUsername(),
                LocalDateTime.now(),
                "bootstrap:admin:" + request.getUsername(),
                PriorityClass.P0_HARD_COMMIT,
                "system:bootstrap",
                List.of("system:bootstrap"),
                payload,
                List.of()
        );
    }

    @SneakyThrows
    public IntentDecision fromLocationSetup(SetupLocationRequest request) {
        String payload = objectMapper.writeValueAsString(request);
        return new IntentDecision(
                UUID.randomUUID().toString(),
                "COMPANY_INIT",
                "location:" + request.getLocationType(),
                LocalDateTime.now(),
                "bootstrap:location:" + request.getLocationType(),
                PriorityClass.P0_HARD_COMMIT,
                "system:bootstrap",
                List.of("system:bootstrap"),
                payload,
                List.of()
        );
    }

    @SneakyThrows
    public IntentDecision fromBusinessSetup(SetupBusinessRequest request) {
        String payload = objectMapper.writeValueAsString(request);
        return new IntentDecision(
                UUID.randomUUID().toString(),
                "COMPANY_INIT",
                "business:config",
                LocalDateTime.now(),
                "bootstrap:business",
                PriorityClass.P0_HARD_COMMIT,
                "system:bootstrap",
                List.of("system:bootstrap"),
                payload,
                List.of()
        );
    }

    @SneakyThrows
    public IntentDecision fromOperationsSetup(SetupOperationsRequest request) {
        String payload = objectMapper.writeValueAsString(request);
        return new IntentDecision(
                UUID.randomUUID().toString(),
                "MODULE_INIT",
                "operations:config",
                LocalDateTime.now(),
                "bootstrap:operations",
                PriorityClass.P0_HARD_COMMIT,
                "system:bootstrap",
                List.of("system:bootstrap"),
                payload,
                List.of()
        );
    }

    @SneakyThrows
    public IntentDecision fromPrinterSetup(SetupPrinterRequest request) {
        String payload = objectMapper.writeValueAsString(request);
        return new IntentDecision(
                UUID.randomUUID().toString(),
                "MODULE_INIT",
                "printer:config",
                LocalDateTime.now(),
                "bootstrap:printer",
                PriorityClass.P0_HARD_COMMIT,
                "system:bootstrap",
                List.of("system:bootstrap"),
                payload,
                List.of()
        );
    }

    @SneakyThrows
    public IntentDecision finalizeSystem() {
        return new IntentDecision(
                UUID.randomUUID().toString(),
                "SYSTEM_INIT",
                "system:ready",
                LocalDateTime.now(),
                "bootstrap:finalize",
                PriorityClass.P0_HARD_COMMIT,
                "system:bootstrap",
                List.of("system:bootstrap"),
                "{\"event\":\"system_ready\"}",
                List.of()
        );
    }
}
