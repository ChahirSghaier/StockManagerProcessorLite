package ch.sghaier.mystocky.export.service;

import ch.sghaier.mystocky.export.dto.ExportFormat;
import ch.sghaier.mystocky.export.dto.ExportType;
import ch.sghaier.mystocky.export.generator.ExportGenerator;
import ch.sghaier.mystocky.export.providers.ExportContext;
import ch.sghaier.mystocky.export.providers.ExportDataProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ExportService {

    private final List<ExportGenerator> generators;
    private final List<ExportDataProvider> providers;

    public byte[] export(
            ExportType type,
            ExportFormat format,
            Object criteria) {

        ExportDataProvider provider = providers.stream()
                .filter(p -> p.supports() == type)
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Type export non supporté"));

        ExportGenerator generator = generators.stream()
                .filter(g -> g.supports() == format)
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Format export non supporté"));

        ExportContext ctx = provider.loadData(criteria);
        return generator.generate(ctx);
    }
}

