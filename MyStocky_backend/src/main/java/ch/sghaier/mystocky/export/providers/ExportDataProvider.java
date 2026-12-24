package ch.sghaier.mystocky.export.providers;

import ch.sghaier.mystocky.export.dto.ExportType;

public interface ExportDataProvider {

    ExportType supports();

    ExportContext loadData(Object criteria);
}
