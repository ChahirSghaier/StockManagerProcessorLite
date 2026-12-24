package ch.sghaier.mystocky.export.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record ThermalReceiptExportRequest(
        @NotNull(message = "language is required and must be one of: fr, en, ar") ReceiptLanguage language,
        @NotNull(message = "paperWidthMm is required") @Min(58) @Max(80) Integer paperWidthMm
) {
}
