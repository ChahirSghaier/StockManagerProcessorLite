package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.reports.ReportPreviewCriteria;
import ch.sghaier.mystocky.dto.reports.ReportPreviewResponse;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.services.ReportPreviewService;
import lombok.RequiredArgsConstructor;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportsController {

    private final ReportPreviewService reportPreviewService;

    @GetMapping("/preview")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ReportPreviewResponse> getPreview(
            @RequestParam(value = "salesDateFrom", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate salesDateFrom,
            @RequestParam(value = "salesDateTo", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate salesDateTo,
            @RequestParam(value = "salesStatus", required = false) String salesStatus,
            @RequestParam(value = "productsActiveOnly", required = false) Boolean productsActiveOnly,
            @RequestParam(value = "productsStockMin", required = false) Integer productsStockMin,
            @RequestParam(value = "auditDateFrom", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate auditDateFrom,
            @RequestParam(value = "auditDateTo", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate auditDateTo,
            @RequestParam(value = "auditAction", required = false) String auditAction
    ) {
        ReportPreviewCriteria criteria;
        try {
            criteria = ReportPreviewCriteria.builder()
                    .salesDateFrom(salesDateFrom)
                    .salesDateTo(salesDateTo)
                    .salesStatus(parseStatus(salesStatus))
                    .productsActiveOnly(productsActiveOnly)
                    .productsStockMin(productsStockMin)
                    .auditDateFrom(auditDateFrom)
                    .auditDateTo(auditDateTo)
                    .auditAction(auditAction)
                    .build();
        } catch (IllegalArgumentException invalidFilter) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(reportPreviewService.buildPreview(criteria));
    }

    private static FactureStatus parseStatus(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return FactureStatus.valueOf(raw.trim());
    }
}
