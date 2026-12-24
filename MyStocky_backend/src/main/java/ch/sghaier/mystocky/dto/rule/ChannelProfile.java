package ch.sghaier.mystocky.dto.rule;

import java.util.List;

public record ChannelProfile(
    String name,
    List<String> allowedUnits,
    String defaultUnit,
    boolean lockedUnit
) {
    public static final ChannelProfile POS = new ChannelProfile(
        "POS", List.of(), null, false
    );
    public static final ChannelProfile WEB = new ChannelProfile(
        "WEB", List.of(), null, false
    );
    public static final ChannelProfile AGENT = new ChannelProfile(
        "AGENT", List.of(), null, false
    );
}
