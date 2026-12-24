package ch.sghaier.mystocky.export.service;

import ch.sghaier.mystocky.export.dto.FactureReceiptCriteria;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;
import ch.sghaier.mystocky.export.generator.ThermalReceiptContentFactory;
import ch.sghaier.mystocky.export.generator.ThermalReceiptRenderer;
import ch.sghaier.mystocky.export.providers.FactureReceiptExportProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ThermalReceiptArtifactService {
    private final FactureReceiptExportProvider receiptProvider;
    private final ThermalReceiptContentFactory contentFactory;
    private final ThermalReceiptRenderer renderer;

    @Transactional(readOnly = true)
    public byte[] exportPdf(String invoiceId, ReceiptLanguage language, int paperWidthMm) {
        return renderer.renderPdf(loadContent(invoiceId, language, paperWidthMm));
    }

    @Transactional(readOnly = true)
    public byte[] exportEscPos(String invoiceId, ReceiptLanguage language, int paperWidthMm) {
        return renderer.renderEscPos(loadContent(invoiceId, language, paperWidthMm));
    }

    private ch.sghaier.mystocky.export.generator.ThermalReceiptContent loadContent(
            String invoiceId, ReceiptLanguage language, int paperWidthMm
    ) {
        if (paperWidthMm != 58 && paperWidthMm != 80) {
            throw new IllegalArgumentException("Thermal paper width must be 58 or 80 mm");
        }
        var context = receiptProvider.loadData(FactureReceiptCriteria.builder()
                .factureId(invoiceId)
                .includeQr(false)
                .language(language)
                .build());
        return contentFactory.create(context.getReceiptFacture(), language, paperWidthMm);
    }
}
