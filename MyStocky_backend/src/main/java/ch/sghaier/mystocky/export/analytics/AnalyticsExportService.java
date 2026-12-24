package ch.sghaier.mystocky.export.analytics;

import ch.sghaier.mystocky.dto.export.AgentReportDTO;
import ch.sghaier.mystocky.dto.export.DailyReportDTO;
import ch.sghaier.mystocky.dto.export.ExecutiveReportDTO;
import ch.sghaier.mystocky.dto.export.ProductReportDTO;
import ch.sghaier.mystocky.export.dto.ExportFormat;
import ch.sghaier.mystocky.domain.entity.AgentDailyFinancialFactJpa;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;

@Service
public class AnalyticsExportService {

    private final ExportQueryService queryService;
    private final AnalyticsPdfGenerator pdfGenerator;
    private final AnalyticsCsvGenerator csvGenerator;

    public AnalyticsExportService(
            ExportQueryService queryService,
            AnalyticsPdfGenerator pdfGenerator,
            AnalyticsCsvGenerator csvGenerator
    ) {
        this.queryService = queryService;
        this.pdfGenerator = pdfGenerator;
        this.csvGenerator = csvGenerator;
    }

    public byte[] exportDailyReport(LocalDate date, ExportFormat format) {
        DailyReportDTO report = queryService.buildDailyReport(date);
        return format == ExportFormat.PDF
                ? pdfGenerator.generateDailyReport(report)
                : csvGenerator.generateDailyReport(report);
    }

    public byte[] exportAgentReport(String agentId, LocalDate date, ExportFormat format) {
        AgentReportDTO report = queryService.buildAgentReport(agentId, date);
        return format == ExportFormat.PDF
                ? pdfGenerator.generateAgentReport(report)
                : csvGenerator.generateAgentReport(report);
    }

    public byte[] exportProductReport(int days, ExportFormat format) {
        ProductReportDTO report = queryService.buildProductReport(days);
        return format == ExportFormat.PDF
                ? pdfGenerator.generateProductReport(report)
                : csvGenerator.generateProductReport(report);
    }

    public byte[] exportExecutiveReport(LocalDate date, ExportFormat format) {
        ExecutiveReportDTO report = queryService.buildExecutiveReport(date);
        return pdfGenerator.generateExecutiveReport(report);
    }

    public byte[] exportAgentFactsCsv(String agentId) {
        List<AgentDailyFinancialFactJpa> facts = queryService.getAgentFacts(agentId);
        return csvGenerator.generateAgentFactsCsv(agentId, facts);
    }
}
