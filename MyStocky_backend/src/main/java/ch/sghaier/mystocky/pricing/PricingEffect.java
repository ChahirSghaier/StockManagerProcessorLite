package ch.sghaier.mystocky.pricing;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Consumer;

public class PricingEffect {

    private final String type;
    private final Object input;
    private final Object output;
    private final String ruleId;
    private final String reason;
    private final transient Consumer<PricingDecision> applier;

    public PricingEffect(String type, Object input, Object output, String ruleId,
                         String reason, Consumer<PricingDecision> applier) {
        this.type = type;
        this.input = input;
        this.output = output;
        this.ruleId = ruleId;
        this.reason = reason;
        this.applier = applier;
    }

    public void applyTo(PricingDecision decision) {
        if (applier != null) applier.accept(decision);
    }

    public Map<String, Object> toTraceEntry() {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("type", type);
        entry.put("input", input);
        entry.put("output", output);
        entry.put("ruleId", ruleId);
        entry.put("reason", reason);
        return entry;
    }

    public String getType() { return type; }
    public Object getInput() { return input; }
    public Object getOutput() { return output; }
    public String getRuleId() { return ruleId; }
    public String getReason() { return reason; }
}
