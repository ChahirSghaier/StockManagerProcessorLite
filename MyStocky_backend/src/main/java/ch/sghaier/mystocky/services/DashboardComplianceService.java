package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.DashboardOptimizationSettingsJpa;
import ch.sghaier.mystocky.dto.dashboard.ComplianceCheckResultDTO;
import ch.sghaier.mystocky.dto.dashboard.ComplianceTotalsDTO;
import ch.sghaier.mystocky.dto.dashboard.EInvoiceComplianceHealthResponse;
import ch.sghaier.mystocky.dto.dashboard.SettlementPriorityInvoiceResponse;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class DashboardComplianceService {

    private static final int MAX_FACTURES = 500;
    private static final Pattern PERIOD_PATTERN = Pattern.compile("^(\\d+)([dhms])$");

    private final InvoiceQueryService invoiceQueryService;
    private final DashboardOptimizationSettingsService dashboardOptimizationSettingsService;

    public List<SettlementPriorityInvoiceResponse> getSettlementPriorities(int limit, String period) {
        Duration duration = parsePeriod(period);
        LocalDateTime cutoff = duration != null ? LocalDateTime.now().minus(duration) : null;
        List<Facture> factures = loadAllFactures();
        if (cutoff != null) {
            factures = factures.stream()
                    .filter(f -> f != null && f.getDateCreation() != null && !f.getDateCreation().isBefore(cutoff))
                    .toList();
        }
        return computeSettlementPriorities(factures, limit);
    }

    public List<SettlementPriorityInvoiceResponse> getSettlementPriorities(int limit) {
        List<Facture> factures = loadAllFactures();
        return computeSettlementPriorities(factures, limit);
    }

    public EInvoiceComplianceHealthResponse getEInvoiceComplianceHealth(String period) {
        Duration duration = parsePeriod(period);
        LocalDateTime cutoff = duration != null ? LocalDateTime.now().minus(duration) : null;
        List<Facture> factures = loadAllFactures();
        if (cutoff != null) {
            factures = factures.stream()
                    .filter(f -> f != null && f.getDateCreation() != null && !f.getDateCreation().isBefore(cutoff))
                    .toList();
        }
        return computeComplianceHealth(factures);
    }

    public EInvoiceComplianceHealthResponse getEInvoiceComplianceHealth() {
        List<Facture> factures = loadAllFactures();
        return computeComplianceHealth(factures);
    }

    private List<Facture> loadAllFactures() {
        return invoiceQueryService.loadFacturesSince(
                LocalDateTime.now().minusDays(365), MAX_FACTURES
        );
    }

    private static double safeDouble(Double value, double defaultValue) {
        return value != null ? value : defaultValue;
    }

    private Duration parsePeriod(String period) {
        if (period == null || period.isBlank()) {
            return null;
        }
        Matcher matcher = PERIOD_PATTERN.matcher(period.trim());
        if (!matcher.matches()) {
            return null;
        }
        long amount = Long.parseLong(matcher.group(1));
        return switch (matcher.group(2)) {
            case "d" -> Duration.ofDays(amount);
            case "h" -> Duration.ofHours(amount);
            case "m" -> Duration.ofMinutes(amount);
            case "s" -> Duration.ofSeconds(amount);
            default -> null;
        };
    }

    private List<SettlementPriorityInvoiceResponse> computeSettlementPriorities(List<Facture> factures, int limit) {
        DashboardOptimizationSettingsJpa settings = dashboardOptimizationSettingsService.getOrCreateDefault();
        LocalDate today = LocalDate.now();

        return factures.stream()
                .filter(f -> f != null)
                .filter(f -> f.getStatut() != null
                        && !FactureStatus.PAYEE.equals(f.getStatut())
                        && !FactureStatus.ANNULEE.equals(f.getStatut()))
                .map(f -> toSettlementPriority(f, settings, today))
                .sorted(Comparator.comparingInt(SettlementPriorityInvoiceResponse::getPriorityScore).reversed())
                .limit(limit > 0 ? limit : Integer.MAX_VALUE)
                .collect(Collectors.toList());
    }

    private SettlementPriorityInvoiceResponse toSettlementPriority(
            Facture facture,
            DashboardOptimizationSettingsJpa settings,
            LocalDate today
    ) {
        double remaining = facture.getMontantTTC() != null ? facture.getMontantTTC().doubleValue() : 0d;
        double amountPaid = facture.getMontantPaye() != null ? facture.getMontantPaye().doubleValue() : 0d;
        double remainingAmount = remaining - amountPaid;

        long overdueDays = 0;
        if (facture.getDateEmission() != null) {
            overdueDays = ChronoUnit.DAYS.between(facture.getDateEmission(), today);
        } else if (facture.getDateCreation() != null) {
            overdueDays = ChronoUnit.DAYS.between(facture.getDateCreation().toLocalDate(), today);
        }

        double amountScore = Math.min(remainingAmount, safeDouble(settings.getSettlementAmountScoreCap(), 34d));
        double overdueScore = Math.min(
                overdueDays * safeDouble(settings.getSettlementOverdueScorePerDay(), 2.4d),
                safeDouble(settings.getSettlementOverdueScoreCap(), 36d)
        );
        double statusScore = lookupStatusScore(facture.getStatut(), settings);
        boolean hasDocument = facture.getDocumentScanne() != null && facture.getDocumentScanne().length > 0;
        double documentPenalty = hasDocument ? 0d : safeDouble(settings.getSettlementMissingDocumentPenalty(), 8d);

        double rawScore = amountScore + overdueScore + statusScore + documentPenalty;
        int priorityScore = (int) Math.round(rawScore);
        String level = resolvePriorityLevel(priorityScore, settings);

        return SettlementPriorityInvoiceResponse.builder()
                .id(facture.getId())
                .invoiceNumber(facture.getNumeroFacture())
                .supplier(facture.getFournisseur())
                .status(facture.getStatut() != null ? facture.getStatut().name() : null)
                .remainingAmount(facture.getResteAPayer())
                .dueDate(facture.getDateEmission())
                .overdueDays((int) overdueDays)
                .hasDocument(hasDocument)
                .priorityScore(priorityScore)
                .priorityLevel(level)
                .build();
    }

    private double lookupStatusScore(FactureStatus status, DashboardOptimizationSettingsJpa settings) {
        if (status == null) {
            return safeDouble(settings.getSettlementStatusOtherScore(), 8d);
        }
        return switch (status) {
            case EN_ATTENTE -> safeDouble(settings.getSettlementStatusEnAttenteScore(), 24d);
            case PARTIELLEMENT_PAYEE -> safeDouble(settings.getSettlementStatusPartiallyPaidScore(), 18d);
            case VALIDEE -> safeDouble(settings.getSettlementStatusValidatedScore(), 14d);
            default -> safeDouble(settings.getSettlementStatusOtherScore(), 8d);
        };
    }

    private String resolvePriorityLevel(int score, DashboardOptimizationSettingsJpa settings) {
        int criticThreshold = settings.getSettlementThresholdCritique() != null
                ? settings.getSettlementThresholdCritique()
                : 75;
        int highThreshold = settings.getSettlementThresholdHaute() != null
                ? settings.getSettlementThresholdHaute()
                : 55;
        int mediumThreshold = settings.getSettlementThresholdMoyenne() != null
                ? settings.getSettlementThresholdMoyenne()
                : 35;

        if (score >= criticThreshold) {
            return "critique";
        }
        if (score >= highThreshold) {
            return "haute";
        }
        if (score >= mediumThreshold) {
            return "moyenne";
        }
        return "basse";
    }

    private EInvoiceComplianceHealthResponse computeComplianceHealth(List<Facture> factures) {
        List<Facture> filtered = factures.stream()
                .filter(f -> f != null)
                .toList();

        long total = filtered.size();
        long withDocument = filtered.stream()
                .filter(f -> f.getDocumentScanne() != null && f.getDocumentScanne().length > 0)
                .count();
        long digitallySigned = filtered.stream()
                .filter(f -> f.getEInvoiceSignatureData() != null
                        && Boolean.TRUE.equals(f.getEInvoiceSignatureData().getDigitalSignatureApplied()))
                .count();
        long pending = filtered.stream()
                .filter(f -> FactureStatus.EN_ATTENTE.equals(f.getStatut()))
                .count();
        long paid = filtered.stream()
                .filter(f -> FactureStatus.PAYEE.equals(f.getStatut()))
                .count();

        ComplianceTotalsDTO totals = ComplianceTotalsDTO.builder()
                .invoices(total)
                .withDocument(withDocument)
                .digitallySigned(digitallySigned)
                .pending(pending)
                .paid(paid)
                .build();

        double signatureCoverage = total > 0 ? (double) digitallySigned / total * 100 : 0;

        ComplianceCheckResultDTO signatureCheck = ComplianceCheckResultDTO.builder()
                .key("digital-signature")
                .label("Signature numerique")
                .status(signatureCoverage >= 80 ? "OK" : signatureCoverage >= 50 ? "WARNING" : "CRITICAL")
                .score(signatureCoverage)
                .detail(digitallySigned + "/" + total + " factures signees numeriquement")
                .build();

        return EInvoiceComplianceHealthResponse.builder()
                .score(signatureCoverage)
                .level(signatureCoverage >= 80 ? "OK" : signatureCoverage >= 50 ? "WARNING" : "CRITICAL")
                .source("digital-compliance")
                .checkedAt(LocalDateTime.now())
                .checks(List.of(signatureCheck))
                .totals(totals)
                .build();
    }
}
