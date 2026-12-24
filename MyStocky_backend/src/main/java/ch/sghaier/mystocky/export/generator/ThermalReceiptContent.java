package ch.sghaier.mystocky.export.generator;

import java.util.List;

public record ThermalReceiptContent(int paperWidthMm, boolean rtl, List<Line> lines) {
    public ThermalReceiptContent {
        lines = List.copyOf(lines);
    }

    public record Line(String text, Kind kind, Alignment alignment) {}

    public enum Kind { TITLE, LABEL, ITEM, TOTAL, EMPHASIS, SEPARATOR, FOOTER }
    public enum Alignment { START, CENTER, END }
}
