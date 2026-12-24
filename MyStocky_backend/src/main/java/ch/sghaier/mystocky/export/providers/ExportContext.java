package ch.sghaier.mystocky.export.providers;

import ch.sghaier.mystocky.domain.entity.AuditLogJpa;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class ExportContext {

    private String titre;
    private String applicationName;
    private LocalDateTime generatedAt;

    private List<Facture> factures;
    private List<ProductJpa> produits;
    private List<AuditLogJpa> audits;

    private Facture receiptFacture;
    private Boolean includeQr;
    private String receiptNotes;
    private ReceiptLanguage receiptLanguage;
}
