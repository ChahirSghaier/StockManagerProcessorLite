package ch.sghaier.mystocky.export.generator;

import ch.sghaier.mystocky.export.dto.ExportFormat;
import ch.sghaier.mystocky.export.providers.ExportContext;

public interface ExportGenerator {

    ExportFormat supports();

    byte[] generate(ExportContext context);
}
