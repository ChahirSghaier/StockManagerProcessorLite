package ch.sghaier.mystocky.export.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FactureReceiptCriteria {
    private String factureId;
    private Boolean includeQr;
    private String notes;
    private ReceiptLanguage language;
}
