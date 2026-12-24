package ch.sghaier.mystocky.dto.rule;

import java.util.List;
import java.util.Map;

public record RuleOverlayContext(
    String clientId,
    String channel,
    List<String> clientRestrictedUnits,
    String clientDefaultUnit,
    List<String> channelAllowedUnits,
    String channelDefaultUnit,
    boolean lockedUnit,
    Map<String, Integer> stockByUnit
) {
    public static Builder builder() { return new Builder(); }

    public static class Builder {
        private String clientId;
        private String channel;
        private List<String> clientRestrictedUnits;
        private String clientDefaultUnit;
        private List<String> channelAllowedUnits;
        private String channelDefaultUnit;
        private boolean lockedUnit;
        private Map<String, Integer> stockByUnit;

        public Builder clientId(String clientId) { this.clientId = clientId; return this; }
        public Builder channel(String channel) { this.channel = channel; return this; }
        public Builder clientRestrictedUnits(List<String> units) { this.clientRestrictedUnits = units; return this; }
        public Builder clientDefaultUnit(String unit) { this.clientDefaultUnit = unit; return this; }
        public Builder channelAllowedUnits(List<String> units) { this.channelAllowedUnits = units; return this; }
        public Builder channelDefaultUnit(String unit) { this.channelDefaultUnit = unit; return this; }
        public Builder lockedUnit(boolean locked) { this.lockedUnit = locked; return this; }
        public Builder stockByUnit(Map<String, Integer> stock) { this.stockByUnit = stock; return this; }

        public RuleOverlayContext build() {
            return new RuleOverlayContext(clientId, channel, clientRestrictedUnits,
                clientDefaultUnit, channelAllowedUnits, channelDefaultUnit, lockedUnit, stockByUnit);
        }
    }
}
