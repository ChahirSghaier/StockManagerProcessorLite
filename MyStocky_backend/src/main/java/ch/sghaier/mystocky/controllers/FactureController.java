package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.sales.application.invoice.ApplyGlobalDiscountCommand;
import ch.sghaier.mystocky.sales.application.invoice.ApplyGlobalDiscountUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CorrectInvoiceFinancialsCommand;
import ch.sghaier.mystocky.sales.application.invoice.CorrectInvoiceFinancialsUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.UpdateInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.AddInvoiceLineUseCase;
import ch.sghaier.mystocky.sales.application.invoice.RemoveInvoiceLineUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceBatchUseCase;
import ch.sghaier.mystocky.sales.application.invoice.RefundPaymentUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnUseCase;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceUseCase;
import ch.sghaier.mystocky.sales.api.rest.InvoiceRequestCommandMapper;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.facture.AnnulationFactureRequest;
import ch.sghaier.mystocky.dto.facture.AnnulationRetourFactureRequest;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.CorrectionFinanciereFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureBatchRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.dto.facture.RemiseGlobaleRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureResponse;
import ch.sghaier.mystocky.dto.facture.RefundRequest;
import ch.sghaier.mystocky.dto.facture.ProductPurchaseInvoiceResponse;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrection;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.facture.FactureService;
import ch.sghaier.mystocky.services.facture.FactureMapper;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/factures")
@RequiredArgsConstructor
@Slf4j
public class FactureController {

    private static final long MAX_UPLOAD_SIZE_BYTES = 10L * 1024L * 1024L;
    private static final Set<String> ALLOWED_UPLOAD_CONTENT_TYPES = Set.of(
            "application/pdf",
            "image/jpeg",
            "image/png"
    );

    private final FactureService factureService;
    private final CreateInvoiceUseCase createInvoiceUseCase;
    private final UpdateInvoiceUseCase updateInvoiceUseCase;
    private final AddInvoiceLineUseCase addInvoiceLineUseCase;
    private final RemoveInvoiceLineUseCase removeInvoiceLineUseCase;
    private final ValidateInvoiceUseCase validateInvoiceUseCase;
    private final CancelInvoiceUseCase cancelInvoiceUseCase;
    private final PayInvoiceUseCase payInvoiceUseCase;
    private final PayInvoiceBatchUseCase payInvoiceBatchUseCase;
    private final RefundPaymentUseCase refundPaymentUseCase;
    private final InvoiceRequestCommandMapper invoiceRequestCommandMapper;
    private final ApplyGlobalDiscountUseCase applyGlobalDiscountUseCase;
    private final CorrectInvoiceFinancialsUseCase correctInvoiceFinancialsUseCase;
    private final InvoiceFinancialCorrectionPort invoiceFinancialCorrectionPort;
    private final CreateInvoiceReturnUseCase createInvoiceReturnUseCase;
    private final CancelInvoiceReturnUseCase cancelInvoiceReturnUseCase;
    private final IntentLogService intentLogService;
    private final CurrentUserProvider currentUserProvider;

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> creerFacture(@RequestBody @Valid CreateFactureRequest request) {
        long start = System.currentTimeMillis();
        String userId = currentUserProvider.getCurrentUserId();
        boolean trustedByAdminWithoutOcr = currentUserProvider.hasRole("ADMIN");
        assertAchatSansLignesAdminOnly(request, trustedByAdminWithoutOcr);
        FactureResponse response = FactureMapper.toResponse(createInvoiceUseCase.execute(
                invoiceRequestCommandMapper.toCreateCommand(request, userId, trustedByAdminWithoutOcr)));
        long durationMs = System.currentTimeMillis() - start;
        if (TypeFacture.VENTE.equals(response.getType()) && response.getId() != null) {
            intentLogService.recordIntent(
                "SALES_FULFILLMENT",
                response.getId(),
                "BACKEND_CONTROLLER",
                userId,
                "",
                "{\"type\":\"VENTE\",\"numero\":\"" + safeStr(response.getNumeroFacture()) + "\"}",
                "{\"id\":\"" + response.getId() + "\",\"statut\":\"" + response.getStatut() + "\"}",
                true,
                durationMs
            );
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    private static String safeStr(String s) { return s != null ? s.replace("\"", "\\\"") : ""; }

    @PutMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> updateFacture(
            @PathVariable String id,
            @RequestBody @Valid CreateFactureRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        boolean trustedByAdminWithoutOcr = currentUserProvider.hasRole("ADMIN");
        assertAchatSansLignesAdminOnly(request, trustedByAdminWithoutOcr);
        FactureResponse response = FactureMapper.toResponse(updateInvoiceUseCase.execute(
                invoiceRequestCommandMapper.toUpdateCommand(id, request, userId)));
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/validation")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> validerFacture(
            @PathVariable String id
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        boolean trustedByAdminWithoutOcr = currentUserProvider.hasRole("ADMIN");
        FactureResponse response = FactureMapper.toResponse(validateInvoiceUseCase.execute(
                new ValidateInvoiceCommand(id, userId, trustedByAdminWithoutOcr)));
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/remise-globale")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> appliquerRemiseGlobale(
            @PathVariable String id,
            @RequestBody @Valid RemiseGlobaleRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        return ResponseEntity.ok(FactureMapper.toResponse(applyGlobalDiscountUseCase.execute(
                new ApplyGlobalDiscountCommand(id, request.getRemiseGlobale(), userId)
        )));
    }

    @PostMapping("/{id}/corrections-financieres")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<InvoiceFinancialCorrection> corrigerMontantNet(
            @PathVariable String id,
            @RequestBody @Valid CorrectionFinanciereFactureRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        InvoiceFinancialCorrection correction = correctInvoiceFinancialsUseCase.execute(
                new CorrectInvoiceFinancialsCommand(
                        id,
                        request.getMontantNetCorrige(),
                        request.getMotif(),
                        userId
                )
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(correction);
    }

    @GetMapping("/{id}/corrections-financieres")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<List<InvoiceFinancialCorrection>> historiqueCorrectionsFinancieres(
            @PathVariable String id
    ) {
        assertInvoiceVisibleToCurrentUser(id);
        return ResponseEntity.ok(invoiceFinancialCorrectionPort.findByInvoiceId(id));
    }

    @PostMapping("/{id}/lignes")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> ajouterLigne(
            @PathVariable String id,
            @RequestBody @Valid LigneFactureRequest ligneRequest
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        FactureResponse response = FactureMapper.toResponse(addInvoiceLineUseCase.execute(
                invoiceRequestCommandMapper.toAddLineCommand(id, ligneRequest, userId)));
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}/lignes/{index}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> supprimerLigne(
            @PathVariable String id,
            @PathVariable int index
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        FactureResponse response = FactureMapper.toResponse(removeInvoiceLineUseCase.execute(
                invoiceRequestCommandMapper.toRemoveLineCommand(id, index, userId)));
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/paiement")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> payerFacture(
            @PathVariable String id,
            @RequestBody @Valid PaiementFactureRequest paiementRequest
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        FactureResponse response = FactureMapper.toResponse(
                payInvoiceUseCase.execute(invoiceRequestCommandMapper.toPayCommand(id, paiementRequest, userId)));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/paiements/batch")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> payerFactureBatch(
            @PathVariable String id,
            @RequestBody @Valid PaiementFactureBatchRequest paiementRequest
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        FactureResponse response = FactureMapper.toResponse(payInvoiceBatchUseCase.execute(
                invoiceRequestCommandMapper.toPayBatchCommand(id, paiementRequest, userId)));
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/annulation")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> annulerFacture(
            @PathVariable String id,
            @RequestBody(required = false) @Valid AnnulationFactureRequest request
    ) {
        long start = System.currentTimeMillis();
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        String motif = request != null ? request.getMotif() : null;
        FactureResponse response = FactureMapper.toResponse(
                cancelInvoiceUseCase.execute(new CancelInvoiceCommand(id, motif, userId)));
        long durationMs = System.currentTimeMillis() - start;
        intentLogService.recordIntent(
            "SALES_CANCELLATION",
            UUID.randomUUID().toString(),
            "BACKEND_CONTROLLER",
            userId,
            "",
            "{\"motif\":\"" + safeStr(motif) + "\"}",
            "{\"id\":\"" + id + "\",\"statut\":\"" + response.getStatut() + "\"}",
            true,
            durationMs
        );
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/remboursement")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> rembourserFacture(
            @PathVariable String id,
            @RequestBody @Valid RefundRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        FactureResponse response = FactureMapper.toResponse(refundPaymentUseCase.execute(
                invoiceRequestCommandMapper.toRefundCommand(id, request, userId)));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/retours")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> enregistrerRetour(
            @PathVariable String id,
            @RequestBody @Valid RetourFactureRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        CreateInvoiceReturnCommand command = new CreateInvoiceReturnCommand(
                id,
                request.getProduitId(),
                request.getUnite(),
                request.getQuantite() == null ? null : BigDecimal.valueOf(request.getQuantite()),
                request.getLigneIndex(),
                request.getLocalisation(),
                request.getMotif(),
                userId,
                request.getIdempotencyKey());
        FactureResponse response = FactureMapper.toResponse(createInvoiceReturnUseCase.execute(command));
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/retours/{retourId}/annulation")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> annulerRetour(
            @PathVariable String id,
            @PathVariable String retourId,
            @RequestBody(required = false) @Valid AnnulationRetourFactureRequest request
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        assertInvoiceVisibleToCurrentUser(id);
        String motif = request != null ? request.getMotif() : null;
        FactureResponse response = FactureMapper.toResponse(cancelInvoiceReturnUseCase.execute(
                new CancelInvoiceReturnCommand(id, retourId, motif, userId)));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/upload")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<FactureResponse> uploadFacture(
            @PathVariable String id,
            @RequestParam("file") MultipartFile file
    ) throws IOException {
        assertValidUploadFile(file);
        String userId = currentUserProvider.getCurrentUserId();
        FactureResponse response = factureService.uploadFacture(id, file, userId);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<FactureResponse> getFacture(@PathVariable String id) {
        if (isScopedInvoiceReader()) {
            return ResponseEntity.ok(factureService.getFactureByIdForAgent(id, currentUserProvider.getCurrentUserId()));
        }
        return ResponseEntity.ok(factureService.getFactureById(id));
    }

    @GetMapping("/{id}/document")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ByteArrayResource> getFactureDocument(@PathVariable String id) {
        FactureService.FactureDocumentPayload payload = isScopedInvoiceReader()
                ? factureService.getFactureDocumentForAgent(id, currentUserProvider.getCurrentUserId())
                : factureService.getFactureDocument(id);

        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(payload.contentType());
        } catch (Exception ex) {
            log.debug("Content-Type document facture invalide pour facture {}: {}", id, payload.contentType(), ex);
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }

        String disposition = ContentDisposition.inline()
                .filename(payload.fileName(), StandardCharsets.UTF_8)
                .build()
                .toString();

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                .body(new ByteArrayResource(payload.content()));
    }

    @GetMapping("/achats/by-produit/{produitId}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<ProductPurchaseInvoiceResponse>> listerAchatsParProduit(
            @PathVariable String produitId,
            @RequestParam(defaultValue = "50") int limit
    ) {
        return ResponseEntity.ok(factureService.listPurchaseInvoicesByProduct(produitId, limit));
    }

    @GetMapping("/achats/factures-liees")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<FactureResponse>> listerFacturesAchatLiees(
            @RequestParam(required = false) String produitId,
            @RequestParam(required = false) String productName,
            @RequestParam(required = false) String excludeFactureId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize
    ) {
        return ResponseEntity.ok(
                factureService.listLinkedPurchaseInvoicesPaged(produitId, productName, excludeFactureId, page, pageSize)
        );
    }

    @GetMapping("/ventes/count-by-produit")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<Map<String, Long>> compterVentesLieesParProduit(
            @RequestParam List<String> produitIds,
            @RequestParam(required = false) String excludeFactureId
    ) {
        if (produitIds == null || produitIds.isEmpty()) {
            return ResponseEntity.ok(new LinkedHashMap<>());
        }

        return ResponseEntity.ok(factureService.countSalesInvoicesByProductIds(produitIds, excludeFactureId));
    }

    @GetMapping("/ventes/by-produit/{produitId}")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<FactureResponse>> listerVentesLieesParProduit(
            @PathVariable String produitId,
            @RequestParam(required = false) String excludeFactureId
    ) {
        return ResponseEntity.ok(factureService.listSalesInvoicesByProduct(produitId, excludeFactureId));
    }

    @GetMapping("/{id}/paiements")
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<PaiementFactureResponse>> listerPaiements(@PathVariable String id) {
        assertInvoiceVisibleToCurrentUser(id);
        return ResponseEntity.ok(factureService.listerPaiements(id));
    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<FactureResponse>> listerFactures(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize,
            @RequestParam(required = false) String statut,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String nature,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo,
            @RequestParam(required = false) String search
    ) {
        int safePage = page == null ? 0 : page;
        int safePageSize = pageSize == null ? 10 : pageSize;
        if (isScopedInvoiceReader()) {
            return ResponseEntity.ok(
                    factureService.listerFacturesPourAgent(
                            currentUserProvider.getCurrentUserId(),
                            safePage,
                            safePageSize,
                            statut,
                            type,
                            nature,
                            source,
                            dateFrom,
                            dateTo,
                            search
                    )
            );
        }
        return ResponseEntity.ok(factureService.listerFactures(safePage, safePageSize, statut, type, nature, source, dateFrom, dateTo, search));
    }

    @DeleteMapping("/{id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> supprimerFacture(@PathVariable String id) {
        String userId = currentUserProvider.getCurrentUserId();
        factureService.supprimerFacture(id, userId);
        return ResponseEntity.noContent().build();
    }

    private void assertAchatSansLignesAdminOnly(CreateFactureRequest request, boolean adminUser) {
        if (request == null || adminUser || !TypeFacture.ACHAT.equals(request.getTypeFacture())) {
            return;
        }

        List<LigneFactureRequest> lignes = request.getLignes();
        if (lignes == null || lignes.isEmpty()) {
            return;
        }

        boolean hasStockLinkedLine = lignes.stream()
                .anyMatch(line -> line != null && (hasText(line.getProduitId()) || line.getNouveauProduit() != null));

        if (!hasStockLinkedLine) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Facture ACHAT agent avec lignes: au moins une ligne doit etre liee a un produit stock"
            );
        }
    }

    private boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }

    private boolean isScopedInvoiceReader() {
        return !currentUserProvider.hasRole("ADMIN")
                && currentUserProvider.hasRole("AGENT");
    }

    private void assertInvoiceVisibleToCurrentUser(String id) {
        if (isScopedInvoiceReader()) {
            factureService.getFactureByIdForAgent(id, currentUserProvider.getCurrentUserId());
        }
    }

    private void assertValidUploadFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Fichier obligatoire");
        }

        if (file.getSize() > MAX_UPLOAD_SIZE_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Fichier trop volumineux (max 10 MB)");
        }

        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_UPLOAD_CONTENT_TYPES.contains(contentType.toLowerCase())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Type de fichier non supporte");
        }
    }
}
