package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureResponse;
import ch.sghaier.mystocky.dto.facture.ProductPurchaseInvoiceResponse;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.repositories.FactureRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
@Service
@RequiredArgsConstructor
@Slf4j
public class FactureService {

    private final FactureRepository factureRepository;
    private final FactureDigitalSignatureService factureDigitalSignatureService;
    private final InvoiceCommandService invoiceCommandService;
    private final InvoiceQueryService invoiceQueryService;

    @Transactional
    @Deprecated(since = "RC2.1", forRemoval = true)
    public FactureResponse creerEtTraiterFacture(CreateFactureRequest request, String userId, boolean trustedByAdminWithoutOcr) {
        return invoiceCommandService.creerEtTraiterFacture(request, userId);
    }

    @Transactional
    public FactureResponse updateFacture(String factureId, CreateFactureRequest request, String userId, boolean trustedByAdminWithoutOcr) {
        return invoiceCommandService.updateFacture(factureId, request, userId);
    }

    @Transactional
    public FactureResponse ajouterLigne(String factureId, LigneFactureRequest request, String userId) {
        return invoiceCommandService.ajouterLigne(factureId, request, userId);
    }

    @Transactional
    public FactureResponse supprimerLigne(String factureId, int index, String userId) {
        return invoiceCommandService.supprimerLigne(factureId, index, userId);
    }

    @Transactional
    public FactureResponse enregistrerRetour(String factureId, RetourFactureRequest request, String userId) {
        return invoiceCommandService.enregistrerRetour(factureId, request, userId);
    }

    @Transactional
    public FactureResponse annulerRetour(String factureId, String retourId, String motif, String userId) {
        return invoiceCommandService.annulerRetour(factureId, retourId, motif, userId);
    }

    @Transactional
    public FactureResponse uploadFacture(String factureId, MultipartFile file, String userId) throws IOException {
        Facture facture = factureRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));

        facture.setDocumentScanne(file.getBytes());
        facture.setDocumentNom(resolveDocumentName(file, facture));
        facture.setTypeDocument(resolveDocumentType(file));
        facture.setDateModification(LocalDateTime.now());

        // OCR module removed in SMP Lite - document upload only
        refreshFactureNature(facture);
        refreshEInvoiceSignature(facture, userId, "FACTURE_WORKFLOW");
        factureRepository.save(facture);
        return FactureMapper.toResponse(facture);
    }

    public List<FactureResponse> listerFactures() {
        return invoiceQueryService.listerFactures();
    }

    public PagedResponse<FactureResponse> listerFactures(int page, int pageSize, String statut) {
        return invoiceQueryService.listerFactures(page, pageSize, statut);
    }

    public PagedResponse<FactureResponse> listerFactures(
            int page,
            int pageSize,
            String statut,
            String type,
            String nature
    ) {
        return invoiceQueryService.listerFactures(page, pageSize, statut, type, nature);
    }

    public PagedResponse<FactureResponse> listerFactures(
            int page,
            int pageSize,
            String statut,
            String type,
            String nature,
            String source,
            String dateFrom,
            String dateTo
    ) {
        return invoiceQueryService.listerFactures(page, pageSize, statut, type, nature, source, dateFrom, dateTo);
    }

    public PagedResponse<FactureResponse> listerFactures(
            int page,
            int pageSize,
            String statut,
            String type,
            String nature,
            String source,
            String dateFrom,
            String dateTo,
            String search
    ) {
        return invoiceQueryService.listerFactures(page, pageSize, statut, type, nature, source, dateFrom, dateTo, search);
    }

    public PagedResponse<FactureResponse> listerFacturesPourAgent(
            String agentId,
            int page,
            int pageSize,
            String statut,
            String type,
            String nature
    ) {
        return invoiceQueryService.listerFacturesPourAgent(agentId, page, pageSize, statut, type, nature);
    }

    public PagedResponse<FactureResponse> listerFacturesPourAgent(
            String agentId,
            int page,
            int pageSize,
            String statut,
            String type,
            String nature,
            String source,
            String dateFrom,
            String dateTo
    ) {
        return invoiceQueryService.listerFacturesPourAgent(agentId, page, pageSize, statut, type, nature, source, dateFrom, dateTo);
    }

    public PagedResponse<FactureResponse> listerFacturesPourAgent(
            String agentId,
            int page,
            int pageSize,
            String statut,
            String type,
            String nature,
            String source,
            String dateFrom,
            String dateTo,
            String search
    ) {
        return invoiceQueryService.listerFacturesPourAgent(agentId, page, pageSize, statut, type, nature, source, dateFrom, dateTo, search);
    }

    public FactureResponse getFactureById(String factureId) {
        return invoiceQueryService.getFactureById(factureId);
    }

    public FactureResponse getFactureByIdForAgent(String factureId, String agentId) {
        return invoiceQueryService.getFactureByIdForAgent(factureId, agentId);
    }

    public FactureDocumentPayload getFactureDocument(String factureId) {
        return invoiceQueryService.getFactureDocument(factureId);
    }

    public FactureDocumentPayload getFactureDocumentForAgent(String factureId, String agentId) {
        return invoiceQueryService.getFactureDocumentForAgent(factureId, agentId);
    }

    public List<PaiementFactureResponse> listerPaiements(String factureId) {
        return invoiceQueryService.listerPaiements(factureId);
    }

    public Map<String, Long> countSalesInvoicesByProductIds(List<String> produitIds, String excludeFactureId) {
        return invoiceQueryService.countSalesInvoicesByProductIds(produitIds, excludeFactureId);
    }

    public List<FactureResponse> listSalesInvoicesByProduct(String produitId, String excludeFactureId) {
        return invoiceQueryService.listSalesInvoicesByProduct(produitId, excludeFactureId);
    }

    // SMP Lite: Purchase-related methods (sales-only focus)
    public List<ProductPurchaseInvoiceResponse> listPurchaseInvoicesByProduct(String produitId, int limit) {
        return invoiceQueryService.listPurchaseInvoicesByProduct(produitId, limit);
    }

    public List<FactureResponse> listLinkedPurchaseInvoices(String produitId, String productName, String excludeFactureId) {
        return invoiceQueryService.listLinkedPurchaseInvoices(produitId, productName, excludeFactureId);
    }

    public PagedResponse<FactureResponse> listLinkedPurchaseInvoicesPaged(
            String produitId, String productName, String excludeFactureId, int page, int pageSize) {
        List<FactureResponse> all = listLinkedPurchaseInvoices(produitId, productName, excludeFactureId);
        int total = all.size();
        int start = page * pageSize;
        int end = Math.min(start + pageSize, total);
        List<FactureResponse> content = start < total ? all.subList(start, end) : List.of();
        int totalPages = (int) Math.ceil((double) total / pageSize);
        return PagedResponse.<FactureResponse>builder()
                .content(content)
                .page(page)
                .pageSize(pageSize)
                .totalElements((long) total)
                .totalPages(totalPages)
                .hasNext(page < totalPages - 1)
                .hasPrevious(page > 0)
                .build();
    }

    @Transactional
    public void supprimerFacture(String factureId, String userId) {
        invoiceCommandService.supprimerFacture(factureId, userId);
    }

    private String resolveDocumentName(MultipartFile file, Facture facture) {
        String originalName = file != null ? file.getOriginalFilename() : null;
        String sanitizedOriginal = sanitizeFileName(originalName);
        if (hasText(sanitizedOriginal)) {
            return sanitizedOriginal;
        }

        String invoiceNumber = facture != null && hasText(facture.getNumeroFacture())
                ? facture.getNumeroFacture().trim()
                : String.valueOf(System.currentTimeMillis());
        return "facture-" + invoiceNumber + resolveFileExtensionFromType(resolveDocumentType(file));
    }

    private String resolveDocumentType(MultipartFile file) {
        if (file == null) {
            return "AUTRE";
        }

        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase() : "";
        if ("application/pdf".equals(contentType)) {
            return "PDF";
        }
        if (contentType.startsWith("image/")) {
            return "IMAGE";
        }

        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "";
        if (fileName.endsWith(".pdf")) {
            return "PDF";
        }
        if (fileName.endsWith(".jpg") || fileName.endsWith(".jpeg") || fileName.endsWith(".png") || fileName.endsWith(".webp")) {
            return "IMAGE";
        }

        return "AUTRE";
    }

    private String resolveFileExtensionFromType(String typeDocument) {
        if ("PDF".equalsIgnoreCase(typeDocument)) {
            return ".pdf";
        }
        if ("IMAGE".equalsIgnoreCase(typeDocument)) {
            return ".jpg";
        }
        return ".bin";
    }

    private String sanitizeFileName(String fileName) {
        if (!hasText(fileName)) {
            return null;
        }

        String normalized = fileName.trim()
                .replace("\\", "_")
                .replace("/", "_")
                .replace(":", "_")
                .replace("\"", "_")
                .replace("*", "_")
                .replace("?", "_")
                .replace("<", "_")
                .replace(">", "_")
                .replace("|", "_")
                .replace(";", "_")
                .replace("=", "_")
                .replace("\r", "_")
                .replace("\n", "_");

        if (normalized.length() > 160) {
            normalized = normalized.substring(normalized.length() - 160);
        }

        return normalized;
    }

    private void refreshEInvoiceSignature(Facture facture, String userId, String context) {
        factureDigitalSignatureService.refreshSignature(facture, userId, context);
    }

    private void refreshFactureNature(Facture facture) {
        if (facture == null) {
            return;
        }
        facture.setNature(FactureNatureRules.resolve(facture.getType(), facture.getLignes()));
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }
    public record FactureDocumentPayload(
            String fileName,
            String contentType,
                        byte[] content
    ) {
    }
}














