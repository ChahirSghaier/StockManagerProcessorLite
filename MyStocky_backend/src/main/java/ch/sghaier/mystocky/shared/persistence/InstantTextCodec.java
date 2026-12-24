package ch.sghaier.mystocky.shared.persistence;

import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import org.springframework.stereotype.Component;

@Component
public class InstantTextCodec {
    private static final DateTimeFormatter FORMATTER = new DateTimeFormatterBuilder()
        .appendInstant(9)
        .toFormatter();

    public String write(Instant value) {
        return value != null ? FORMATTER.format(value) : null;
    }

    public Instant read(String value) {
        return value != null ? Instant.parse(value) : null;
    }
}
