package ch.sghaier.mystocky.dto.setup;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SetupPrinterRequest {
    private String defaultPrinter;
    private String receiptFormat;
    private String paperSize;
}
