package ch.sghaier.mystocky.export.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReceiptExportRequest {
    @JsonAlias({"includeQR", "include_qr"})
    private Boolean includeQr;

    private String notes;

    @NotNull(message = "language is required and must be one of: fr, en, ar")
    private ReceiptLanguage language;
}
