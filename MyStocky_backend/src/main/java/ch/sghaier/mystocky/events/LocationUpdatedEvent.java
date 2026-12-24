package ch.sghaier.mystocky.events;

public record LocationUpdatedEvent(String locationCode, Boolean wasActiveChanged) {
}
