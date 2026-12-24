package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.export.dto.AuditSearchCriteria;
import ch.sghaier.mystocky.export.dto.ExportFormat;
import ch.sghaier.mystocky.export.dto.ExportType;
import ch.sghaier.mystocky.export.dto.FactureReceiptCriteria;
import ch.sghaier.mystocky.export.dto.FactureSearchCriteria;
import ch.sghaier.mystocky.export.dto.ProduitSearchCriteria;
import ch.sghaier.mystocky.export.dto.ReceiptExportRequest;
import ch.sghaier.mystocky.export.dto.ThermalReceiptExportRequest;
import ch.sghaier.mystocky.export.service.ExportService;
import ch.sghaier.mystocky.export.service.ThermalReceiptArtifactService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.facture.FactureService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/export")
@RequiredArgsConstructor
public class ExportController {

    private final ExportService exportService;
    private final ThermalReceiptArtifactService thermalReceiptArtifactService;
    private final CurrentUserProvider currentUserProvider;
    private final FactureService factureService;

    @PostMapping("/factures")
    @Intent(IntentType.EXPORT)
    public ResponseEntity<byte[]> exportFactures(
            @RequestBody(required = false) FactureSearchCriteria criteria,
            @RequestParam ExportFormat format
    ) {
        ensureAdmin();

        byte[] data = exportService.export(
                ExportType.FACTURE,
                format,
                criteria == null ? new FactureSearchCriteria() : criteria
        );

        return buildResponse(data, format, "factures");
    }

    @PostMapping("/produits")
    @Intent(IntentType.EXPORT)
    public ResponseEntity<byte[]> exportProduits(
            @RequestBody(required = false) ProduitSearchCriteria criteria,
            @RequestParam ExportFormat format
    ) {
        ensureAdmin();

        byte[] data = exportService.export(
                ExportType.PRODUIT,
                format,
                criteria == null ? new ProduitSearchCriteria() : criteria
        );

        return buildResponse(data, format, "produits");
    }

    @PostMapping("/audits")
    @Intent(IntentType.EXPORT)
    public ResponseEntity<byte[]> exportAudits(
            @RequestBody(required = false) AuditSearchCriteria criteria,
            @RequestParam ExportFormat format
    ) {
        ensureAdmin();

        byte[] data = exportService.export(
                ExportType.AUDIT,
                format,
                criteria == null ? new AuditSearchCriteria() : criteria
        );

        return buildResponse(data, format, "audits");
    }

    @PostMapping("/factures/{id}/receipt")
    @Intent(IntentType.EXPORT)
    public ResponseEntity<byte[]> exportReceipt(
            @PathVariable("id") String factureId,
            @Valid @RequestBody ReceiptExportRequest request
    ) {
        ensureReceiptAccess(factureId);

        FactureReceiptCriteria criteria = FactureReceiptCriteria.builder()
                .factureId(factureId)
                .includeQr(Boolean.TRUE.equals(request.getIncludeQr()))
                .notes(request.getNotes())
                .language(request.getLanguage())
                .build();

        byte[] data = exportService.export(
                ExportType.FACTURE_RECEIPT,
                ExportFormat.PDF,
                criteria
        );

        return buildResponse(data, ExportFormat.PDF, "facture-" + factureId);
    }

    @PostMapping("/factures/{id}/receipt/thermal.pdf")
    @Intent(IntentType.EXPORT)
    public ResponseEntity<byte[]> exportThermalReceiptPdf(
            @PathVariable("id") String factureId,
            @Valid @RequestBody ThermalReceiptExportRequest request
    ) {
        ensureReceiptAccess(factureId);
        validateThermalWidth(request.paperWidthMm());
        byte[] data = thermalReceiptArtifactService.exportPdf(factureId, request.language(), request.paperWidthMm());
        return thermalResponse(data, "application/pdf", factureId, request.paperWidthMm(), "pdf");
    }

    @PostMapping("/factures/{id}/receipt/thermal.escpos")
    @Intent(IntentType.EXPORT)
    public ResponseEntity<byte[]> exportThermalReceiptEscPos(
            @PathVariable("id") String factureId,
            @Valid @RequestBody ThermalReceiptExportRequest request
    ) {
        ensureReceiptAccess(factureId);
        validateThermalWidth(request.paperWidthMm());
        byte[] data = thermalReceiptArtifactService.exportEscPos(factureId, request.language(), request.paperWidthMm());
        return thermalResponse(data, "application/vnd.smp.escpos", factureId, request.paperWidthMm(), "escpos");
    }

    private void validateThermalWidth(Integer width) {
        if (width == null || (width != 58 && width != 80)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "paperWidthMm must be 58 or 80");
        }
    }

    private ResponseEntity<byte[]> thermalResponse(byte[] data, String mediaType, String invoiceId, int width, String extension) {
        String safeId = invoiceId.replaceAll("[^A-Za-z0-9._-]", "_");
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(mediaType))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=receipt-" + safeId + "-" + width + "mm." + extension)
                .body(data);
    }

    private ResponseEntity<byte[]> buildResponse(
            byte[] data,
            ExportFormat format,
            String name
    ) {
        String extension = format == ExportFormat.PDF ? ".pdf" : ".xlsx";
        MediaType contentType = format == ExportFormat.PDF
                ? MediaType.APPLICATION_PDF
                : MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

        return ResponseEntity.ok()
                .contentType(contentType)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=myStocky-" + name + extension)
                .body(data);
    }

    private void ensureAdmin() {
        if (!currentUserProvider.hasRole("ADMIN")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acces reserve aux administrateurs");
        }
    }

    private void ensureReceiptRole() {
        if (!currentUserProvider.hasRole("ADMIN")
                && !currentUserProvider.hasRole("AGENT")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acces reserve aux administrateurs et agents");
        }
    }

    private void ensureReceiptAccess(String factureId) {
        ensureReceiptRole();
        if (!currentUserProvider.hasRole("ADMIN")) {
            factureService.getFactureByIdForAgent(factureId, currentUserProvider.getCurrentUserId());
        }
    }
}
