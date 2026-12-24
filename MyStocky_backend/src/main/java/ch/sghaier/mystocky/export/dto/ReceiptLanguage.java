package ch.sghaier.mystocky.export.dto;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum ReceiptLanguage {
    FR("fr"),
    EN("en"),
    AR("ar");

    private final String code;

    ReceiptLanguage(String code) {
        this.code = code;
    }

    @JsonCreator
    public static ReceiptLanguage fromCode(String code) {
        for (ReceiptLanguage language : values()) {
            if (language.code.equals(code)) {
                return language;
            }
        }
        return null;
    }

    @JsonValue
    public String getCode() {
        return code;
    }
}
