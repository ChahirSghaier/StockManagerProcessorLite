package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.PaymentLedgerJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaPaymentLedgerRepository;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.PaiementFactureResponse;
import ch.sghaier.mystocky.dto.facture.ProductPurchaseInvoiceResponse;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.entities.facture.RemboursementFacture;
import ch.sghaier.mystocky.exception.NotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class InvoiceQueryService {

    private static final int MAX_LEGACY_INVOICE_LIST = 1000;

    private final InvoiceWorkflowSupport invoiceWorkflowSupport;
    private final JpaInvoiceRepository jpaInvoiceRepository;
    private final JpaInvoiceLineRepository jpaInvoiceLineRepository;
    private final JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    private final JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    private final JpaPaymentLedgerRepository paymentLedgerRepository;
    private final InvoiceMapper invoiceMapper;
    private final InvoiceFinancialCorrectionPort financialCorrections;

    public List<FactureResponse> listerFactures() {
        return jpaInvoiceRepository.findAllByOrderByDateCreationDesc(
                        PageRequest.of(0, MAX_LEGACY_INVOICE_LIST)
                ).getContent().stream()
                .map(this::toFacture)
                .map(FactureMapper::toResponse)
                .toList();
    }

    public PagedResponse<FactureResponse> listerFactures(int page, int pageSize, String statut) {
        return listerFactures(page, pageSize, statut, null, null, null, null, null, null);
    }

    public PagedResponse<FactureResponse> listerFactures(
            int page,
            int pageSize,
            String statut,
            String type,
            String nature
    ) {
        return listerFactures(page, pageSize, statut, type, nature, null, null, null, null);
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
        return listerFactures(page, pageSize, statut, type, nature, source, dateFrom, dateTo, null);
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
        PageRequest pageable = buildPageRequest(page, pageSize);
        FactureStatus factureStatus = invoiceWorkflowSupport.hasText(statut) ? parseStatut(statut) : null;
        TypeFacture factureType = invoiceWorkflowSupport.hasText(type) ? parseType(type) : null;
        FactureNature factureNature = invoiceWorkflowSupport.hasText(nature) ? parseNature(nature) : null;

        return toPagedResponse(findPagedInvoices(pageable, factureStatus, factureType, factureNature, source, dateFrom, dateTo, search));
    }

    public PagedResponse<FactureResponse> listerFacturesPourAgent(
            String agentId,
            int page,
            int pageSize,
            String statut,
            String type,
            String nature
    ) {
        return listerFacturesPourAgent(agentId, page, pageSize, statut, type, nature, null, null, null, null);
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
        return listerFacturesPourAgent(agentId, page, pageSize, statut, type, nature, source, dateFrom, dateTo, null);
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
        String normalizedAgentId = agentId == null ? "" : agentId.trim();
        if (normalizedAgentId.isBlank()) {
            throw new IllegalArgumentException("agentId obligatoire");
        }

        PageRequest pageable = buildPageRequest(page, pageSize);
        FactureStatus factureStatus = invoiceWorkflowSupport.hasText(statut) ? parseStatut(statut) : null;
        TypeFacture factureType = invoiceWorkflowSupport.hasText(type) ? parseType(type) : null;
        FactureNature factureNature = invoiceWorkflowSupport.hasText(nature) ? parseNature(nature) : null;

        return toPagedResponse(findAgentPagedInvoicesWithFilters(
                normalizedAgentId, pageable, factureStatus, factureType, factureNature, source, dateFrom, dateTo, search
        ));
    }

    public FactureResponse getFactureById(String factureId) {
        InvoiceJpa jpa = jpaInvoiceRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));
        return FactureMapper.toResponse(toFacture(jpa));
    }

    public FactureResponse getFactureByIdForAgent(String factureId, String agentId) {
        String normalizedAgentId = agentId == null ? "" : agentId.trim();
        if (normalizedAgentId.isBlank()) {
            throw new IllegalArgumentException("agentId obligatoire");
        }

        InvoiceJpa jpa = jpaInvoiceRepository.findById(factureId)
                .filter(candidate -> normalizedAgentId.equals(candidate.getAgentId()))
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));
        return FactureMapper.toResponse(toFacture(jpa));
    }

    public FactureService.FactureDocumentPayload getFactureDocument(String factureId) {
        InvoiceJpa jpa = jpaInvoiceRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));
        return toDocumentPayload(jpa, factureId);
    }

    public FactureService.FactureDocumentPayload getFactureDocumentForAgent(String factureId, String agentId) {
        String normalizedAgentId = agentId == null ? "" : agentId.trim();
        if (normalizedAgentId.isBlank()) {
            throw new IllegalArgumentException("agentId obligatoire");
        }

        InvoiceJpa jpa = jpaInvoiceRepository.findById(factureId)
                .filter(candidate -> normalizedAgentId.equals(candidate.getAgentId()))
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));
        return toDocumentPayload(jpa, factureId);
    }

    private FactureService.FactureDocumentPayload toDocumentPayload(InvoiceJpa jpa, String factureId) {
        byte[] content = jpa.getDocumentScanne();
        if (content == null || content.length == 0) {
            throw new NotFoundException("Document introuvable pour la facture : " + factureId);
        }

        String fallbackInvoiceNumber = invoiceWorkflowSupport.hasText(jpa.getNumeroFacture())
                ? jpa.getNumeroFacture().trim()
                : factureId;
        String fallbackName = "facture-" + invoiceWorkflowSupport.sanitizeFileName(fallbackInvoiceNumber)
                + resolveFileExtensionFromType(jpa.getDocumentType());

        String documentName = invoiceWorkflowSupport.sanitizeFileName(jpa.getDocumentNom());
        if (!invoiceWorkflowSupport.hasText(documentName)) {
            documentName = fallbackName;
        }

        String contentType = resolveContentTypeForDownload(jpa.getDocumentType(), documentName);
        return new FactureService.FactureDocumentPayload(documentName, contentType, content);
    }

    public List<PaiementFactureResponse> listerPaiements(String factureId) {
        InvoiceJpa jpa = jpaInvoiceRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));
        Facture facture = toFacture(jpa);
        FactureResponse response = FactureMapper.toResponse(facture);
        List<PaiementFactureResponse> history = response.getHistoriquePaiements();
        return history == null ? List.of() : history;
    }


    public List<Facture> loadRecentFactures(int max) {
        List<InvoiceJpa> invoices = jpaInvoiceRepository.findAllByOrderByDateCreationDesc(
                PageRequest.of(0, max)
        ).getContent();
        return bulkToFacture(invoices);
    }

    public List<Facture> loadFacturesSince(LocalDateTime from, int max) {
        List<InvoiceJpa> invoices = jpaInvoiceRepository.findByDateCreationGreaterThanEqualOrderByDateCreationDesc(
                from, PageRequest.of(0, max)
        ).getContent();
        return bulkToFacture(invoices);
    }

    private List<Facture> bulkToFacture(List<InvoiceJpa> invoices) {
        if (invoices.isEmpty()) return List.of();
        List<String> ids = invoices.stream().map(InvoiceJpa::getId).toList();
        Map<String, List<ch.sghaier.mystocky.domain.entity.InvoiceLineJpa>> linesMap = jpaInvoiceLineRepository.findByInvoice_IdIn(ids).stream()
                .collect(Collectors.groupingBy(l -> l.getInvoice().getId()));
        Map<String, List<ch.sghaier.mystocky.domain.entity.InvoicePaymentJpa>> paymentsMap = jpaInvoicePaymentRepository.findByInvoice_IdIn(ids).stream()
                .collect(Collectors.groupingBy(p -> p.getInvoice().getId()));
        Map<String, List<ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa>> returnsMap = jpaInvoiceReturnRepository.findByInvoice_IdIn(ids).stream()
                .collect(Collectors.groupingBy(r -> r.getInvoice().getId()));
        Map<String, List<PaymentLedgerJpa>> ledgersMap = paymentLedgerRepository.findByInvoice_IdInOrderByCreatedAtAsc(ids).stream()
                .collect(Collectors.groupingBy(l -> l.getInvoice().getId()));
        return invoices.stream()
                .map(inv -> {
                    Facture facture = invoiceMapper.toFacture(
                            inv,
                            linesMap.getOrDefault(inv.getId(), List.of()),
                            paymentsMap.getOrDefault(inv.getId(), List.of()),
                            returnsMap.getOrDefault(inv.getId(), List.of())
                    );
                    hydrateLedger(facture, ledgersMap.getOrDefault(inv.getId(), List.of()));
                    return facture;
                })
                .toList();
    }

    public List<ProductPurchaseInvoiceResponse> listPurchaseInvoicesByProduct(String produitId, int limit) {
        String normalizedProduitId = produitId == null ? "" : produitId.trim();
        if (normalizedProduitId.isBlank()) {
            throw new IllegalArgumentException("produitId obligatoire");
        }

        int safeLimit = Math.max(1, limit);
        Map<String, ProductPurchaseInvoiceResponse> unique = new LinkedHashMap<>();

        appendInvoiceLinePurchases(normalizedProduitId, safeLimit, unique);

        return unique.values().stream()
                .sorted((a, b) -> Long.compare(resolvePurchaseSortTimestamp(b), resolvePurchaseSortTimestamp(a)))
                .limit(safeLimit)
                .toList();
    }

    public Map<String, Long> countSalesInvoicesByProductIds(List<String> produitIds, String excludeFactureId) {
        Map<String, Long> counts = new LinkedHashMap<>();
        if (produitIds == null || produitIds.isEmpty()) {
            return counts;
        }

        Set<String> targetIds = new HashSet<>();
        for (String produitId : produitIds) {
            String normalized = produitId == null ? "" : produitId.trim();
            if (!normalized.isBlank() && targetIds.add(normalized)) {
                counts.put(normalized, 0L);
            }
        }

        if (targetIds.isEmpty()) {
            return counts;
        }

        String excludedId = excludeFactureId == null ? "" : excludeFactureId.trim();
        List<Facture> invoices = findSalesInvoicesByProductIds(targetIds, excludedId);
        for (Facture facture : invoices) {
            if (facture == null
                    || !TypeFacture.VENTE.equals(facture.getType())
                    || FactureStatus.ANNULEE.equals(facture.getStatut())
                    || (!excludedId.isBlank() && excludedId.equals(facture.getId()))) {
                continue;
            }

            Set<String> invoiceProductIds = new HashSet<>();
            for (LigneFacture line : facture.getLignes() == null ? List.<LigneFacture>of() : facture.getLignes()) {
                String lineProductId = line != null && line.getProduitId() != null ? line.getProduitId().trim() : "";
                if (!lineProductId.isBlank() && targetIds.contains(lineProductId)) {
                    invoiceProductIds.add(lineProductId);
                }
            }

            for (String productId : invoiceProductIds) {
                counts.computeIfPresent(productId, (ignored, current) -> current + 1L);
            }
        }

        return counts;
    }

    public List<FactureResponse> listSalesInvoicesByProduct(String produitId, String excludeFactureId) {
        String normalizedProduitId = produitId == null ? "" : produitId.trim();
        if (normalizedProduitId.isBlank()) {
            throw new IllegalArgumentException("produitId obligatoire");
        }

        String excludedId = excludeFactureId == null ? "" : excludeFactureId.trim();

        return findSalesInvoicesByProductId(normalizedProduitId, excludedId).stream()
                .filter(facture -> facture != null
                        && TypeFacture.VENTE.equals(facture.getType())
                        && !FactureStatus.ANNULEE.equals(facture.getStatut())
                        && (excludedId.isBlank() || !excludedId.equals(facture.getId())))
                .filter(facture -> safeLines(facture).stream()
                        .map(line -> line != null && line.getProduitId() != null ? line.getProduitId().trim() : "")
                        .anyMatch(normalizedProduitId::equals))
                .sorted((left, right) -> Long.compare(resolveFactureSortTimestamp(right), resolveFactureSortTimestamp(left)))
                .map(FactureMapper::toResponse)
                .toList();
    }

    public List<FactureResponse> listLinkedPurchaseInvoices(
            String produitId,
            String productName,
            String excludeFactureId
    ) {
        String normalizedProduitId = produitId == null ? "" : produitId.trim();
        String normalizedProductName = normalizeLinkedPurchaseProductName(productName);
        if (normalizedProduitId.isBlank() && normalizedProductName.isBlank()) {
            throw new IllegalArgumentException("produitId ou productName obligatoire");
        }

        String excludedId = excludeFactureId == null ? "" : excludeFactureId.trim();

        return findLinkedPurchaseCandidates(
                        normalizedProduitId,
                        normalizedProductName,
                        excludedId
                ).stream()
                .filter(facture -> facture != null
                        && TypeFacture.ACHAT.equals(facture.getType())
                        && !FactureStatus.ANNULEE.equals(facture.getStatut())
                        && (excludedId.isBlank() || !excludedId.equals(facture.getId())))
                .filter(facture -> matchesLinkedPurchaseInvoice(
                        facture,
                        normalizedProduitId,
                        normalizedProductName
                ))
                .sorted((left, right) -> Long.compare(resolveFactureSortTimestamp(right), resolveFactureSortTimestamp(left)))
                .map(FactureMapper::toResponse)
                .toList();
    }

    private void appendInvoiceLinePurchases(
            String produitId,
            int safeLimit,
            Map<String, ProductPurchaseInvoiceResponse> unique
    ) {
        List<Facture> invoices = findPurchaseInvoicesByProductId(produitId, safeLimit);
        for (Facture facture : invoices) {
            if (facture == null
                    || !TypeFacture.ACHAT.equals(facture.getType())
                    || FactureStatus.ANNULEE.equals(facture.getStatut())) {
                continue;
            }

            if (facture.getLignes() == null || facture.getLignes().isEmpty()) {
                continue;
            }

            for (LigneFacture line : facture.getLignes()) {
                if (line == null || line.getProduitId() == null || !produitId.equals(line.getProduitId().trim())) {
                    continue;
                }

                BigDecimal quantity = line.getQuantite() == null ? BigDecimal.ZERO : BigDecimal.valueOf(line.getQuantite());
                BigDecimal price = line.getPrixUnitaire() == null ? BigDecimal.ZERO : line.getPrixUnitaire();
                if (quantity.compareTo(BigDecimal.ZERO) <= 0 || price.compareTo(BigDecimal.ZERO) < 0) {
                    continue;
                }

                ProductPurchaseInvoiceResponse entry = buildPurchaseInvoiceResponse(
                        facture.getId(),
                        facture.getNumeroFacture(),
                        facture.getFournisseurId(),
                        facture.getFournisseur(),
                        facture.getDateEmission(),
                        facture.getStatut(),
                        quantity,
                        line.getUnite(),
                        price,
                        line.getNetHT() != null ? line.getNetHT() : price.multiply(quantity),
                        facture.getDateCreation(),
                        "INVOICE_LINE"
                );

                unique.putIfAbsent(buildPurchaseEntryKey(entry), entry);
                if (unique.size() >= safeLimit) {
                    return;
                }
            }
        }
    }


    private ProductPurchaseInvoiceResponse buildPurchaseInvoiceResponse(
            String factureId,
            String numeroFacture,
            String fournisseurId,
            String fournisseur,
            LocalDate dateEmission,
            FactureStatus statut,
            BigDecimal quantite,
            String unite,
            BigDecimal prixUnitaire,
            BigDecimal montantLigne,
            LocalDateTime dateCreation,
            String source
    ) {
        ProductPurchaseInvoiceResponse entry = new ProductPurchaseInvoiceResponse();
        entry.setFactureId(factureId);
        entry.setNumeroFacture(numeroFacture);
        entry.setFournisseurId(fournisseurId);
        entry.setFournisseur(fournisseur);
        entry.setDateEmission(dateEmission);
        entry.setStatut(statut);
        entry.setQuantite(quantite);
        entry.setUnite(unite);
        entry.setPrixUnitaire(prixUnitaire);
        entry.setMontantLigne(montantLigne);
        entry.setDateCreation(dateCreation);
        setPurchaseSourceIfSupported(entry, source);
        return entry;
    }

    private void setPurchaseSourceIfSupported(ProductPurchaseInvoiceResponse entry, String source) {
        try {
            ProductPurchaseInvoiceResponse.class
                    .getMethod("setSource", String.class)
                    .invoke(entry, source);
        } catch (NoSuchMethodException ex) {
            log.trace("Champ source absent sur ProductPurchaseInvoiceResponse, compatibilite ancienne version", ex);
        } catch (ReflectiveOperationException ex) {
            log.debug("Impossible de renseigner la source d'achat", ex);
        }
    }
    private String buildPurchaseEntryKey(ProductPurchaseInvoiceResponse entry) {
        String quantite = entry.getQuantite() == null ? "0" : entry.getQuantite().stripTrailingZeros().toPlainString();
        String prixUnitaire = entry.getPrixUnitaire() == null ? "0" : entry.getPrixUnitaire().stripTrailingZeros().toPlainString();
        String dateEmission = entry.getDateEmission() == null ? "" : entry.getDateEmission().toString();
        String dateCreation = entry.getDateCreation() == null ? "" : entry.getDateCreation().toString();

        return String.join("||",
                String.valueOf(entry.getFactureId()),
                String.valueOf(entry.getNumeroFacture()),
                String.valueOf(entry.getUnite()),
                quantite,
                prixUnitaire,
                dateEmission,
                dateCreation
        );
    }

    private long resolvePurchaseSortTimestamp(ProductPurchaseInvoiceResponse entry) {
        if (entry == null) {
            return 0L;
        }
        if (entry.getDateCreation() != null) {
            return entry.getDateCreation().toEpochSecond(java.time.ZoneOffset.UTC);
        }
        if (entry.getDateEmission() != null) {
            return entry.getDateEmission().toEpochDay() * 86_400L;
        }
        return 0L;
    }

    private long resolveFactureSortTimestamp(Facture facture) {
        if (facture == null) {
            return 0L;
        }
        if (facture.getDateCreation() != null) {
            return facture.getDateCreation().toEpochSecond(java.time.ZoneOffset.UTC);
        }
        if (facture.getDateModification() != null) {
            return facture.getDateModification().toEpochSecond(java.time.ZoneOffset.UTC);
        }
        if (facture.getDateEmission() != null) {
            return facture.getDateEmission().toEpochDay() * 86_400L;
        }
        return 0L;
    }

    private List<LigneFacture> safeLines(Facture facture) {
        if (facture == null || facture.getLignes() == null) {
            return List.of();
        }
        return facture.getLignes();
    }

    private List<Facture> findPurchaseInvoicesByProductId(String produitId, int safeLimit) {
        int limit = Math.max(25, safeLimit * 4);
        return jpaInvoiceRepository.findByProductInLines(produitId, TypeFacture.ACHAT.name(), PageRequest.of(0, limit))
                .stream()
                .map(this::toFacture)
                .toList();
    }

    private List<Facture> findSalesInvoicesByProductId(String produitId, String excludedId) {
        return jpaInvoiceRepository.findByProductInLines(produitId, TypeFacture.VENTE.name(), PageRequest.of(0, 1000))
                .stream()
                .filter(f -> excludedId.isBlank() || !excludedId.equals(f.getId()))
                .map(this::toFacture)
                .toList();
    }

    private List<Facture> findSalesInvoicesByProductIds(Set<String> produitIds, String excludedId) {
        return jpaInvoiceRepository.findByProductIdsInLines(produitIds, TypeFacture.VENTE.name())
                .stream()
                .filter(f -> excludedId.isBlank() || !excludedId.equals(f.getId()))
                .map(this::toFacture)
                .toList();
    }

    private List<Facture> findLinkedPurchaseCandidates(
            String produitId,
            String normalizedProductName,
            String excludedId
    ) {
        return jpaInvoiceRepository.findByProductInLinesOrName(
                        produitId,
                        normalizedProductName,
                        TypeFacture.ACHAT.name(),
                        PageRequest.of(0, 1000)
                ).stream()
                .filter(f -> excludedId.isBlank() || !excludedId.equals(f.getId()))
                .map(this::toFacture)
                .toList();
    }

    private Page<Facture> findAgentPagedInvoicesWithFilters(
            String agentId,
            PageRequest pageable,
            FactureStatus statut,
            TypeFacture type,
            FactureNature nature,
            String source,
            String dateFrom,
            String dateTo,
            String search
    ) {
        boolean hasComplexFilters = invoiceWorkflowSupport.hasText(source)
                || invoiceWorkflowSupport.hasText(dateFrom)
                || invoiceWorkflowSupport.hasText(dateTo);

        if (!hasComplexFilters && !invoiceWorkflowSupport.hasText(search)) {
            Page<InvoiceJpa> jpaPage = findAgentPagedInvoices(agentId, pageable, statut, type, nature);
            return jpaPage.map(this::toFacture);
        }

        if (!hasComplexFilters) {
            Page<InvoiceJpa> jpaPage = jpaInvoiceRepository.findByAgentIdWithFiltersAndSearch(
                    agentId,
                    statut != null ? statut.name() : null,
                    type != null ? type.name() : null,
                    nature != null ? nature.name() : null,
                    search,
                    pageable
            );
            return jpaPage.map(this::toFacture);
        }

        List<InvoiceJpa> baseResults = findAgentInvoiceJpaListByFilters(agentId, statut, type, nature);
        return applySourceDatePagination(baseResults, pageable, source, dateFrom, dateTo, search);
    }

    private Page<Facture> findPagedInvoices(
            PageRequest pageable,
            FactureStatus statut,
            TypeFacture type,
            FactureNature nature,
            String source,
            String dateFrom,
            String dateTo,
            String search
    ) {
        boolean hasComplexFilters = invoiceWorkflowSupport.hasText(source)
                || invoiceWorkflowSupport.hasText(dateFrom)
                || invoiceWorkflowSupport.hasText(dateTo);

        if (!hasComplexFilters && !invoiceWorkflowSupport.hasText(search)) {
            return findPagedInvoicesSimple(pageable, statut, type, nature).map(this::toFacture);
        }

        if (!hasComplexFilters) {
            Page<InvoiceJpa> jpaPage = jpaInvoiceRepository.findByFiltersWithSearch(
                    statut != null ? statut.name() : null,
                    type != null ? type.name() : null,
                    nature != null ? nature.name() : null,
                    search,
                    pageable
            );
            return jpaPage.map(this::toFacture);
        }

        List<InvoiceJpa> baseResults = findInvoiceJpaListByFilters(statut, type, nature);
        return applySourceDatePagination(baseResults, pageable, source, dateFrom, dateTo, search);
    }

    private Page<Facture> applySourceDatePagination(
            List<InvoiceJpa> baseResults,
            PageRequest pageable,
            String source,
            String dateFrom,
            String dateTo,
            String search
    ) {
        String normalizedSource = normalizeFilterValue(source);
        boolean checkLines = "STOCK".equals(normalizedSource);
        boolean checkPayment = "PAYMENT".equals(normalizedSource) || "PAIEMENT".equals(normalizedSource);
        boolean checkDocument = "DOCUMENT".equals(normalizedSource);
        boolean checkReturns = "RETURNS".equals(normalizedSource) || "RETOURS".equals(normalizedSource);

        Set<String> idsWithLines = checkLines ? jpaInvoiceRepository.findAllInvoiceIdsWithLines() : Set.of();
        Set<String> idsWithReturns = checkReturns ? jpaInvoiceRepository.findAllInvoiceIdsWithReturns() : Set.of();

        LocalDateTime from = invoiceWorkflowSupport.hasText(dateFrom) ? parseDateBound(dateFrom, false) : null;
        LocalDateTime to = invoiceWorkflowSupport.hasText(dateTo) ? parseDateBound(dateTo, true) : null;

        String searchLower = search != null ? search.trim().toLowerCase(Locale.ROOT) : null;

        List<InvoiceJpa> filtered = baseResults.stream()
                .filter(inv -> !checkLines || idsWithLines.contains(inv.getId()))
                .filter(inv -> !checkReturns || idsWithReturns.contains(inv.getId()))
                .filter(inv -> !checkPayment || !"PAYEE".equals(inv.getStatut()))
                .filter(inv -> !checkDocument || inv.getDocumentScanne() != null)
                .filter(inv -> from == null || (inv.getDateCreation() != null && !inv.getDateCreation().isBefore(from)))
                .filter(inv -> to == null || (inv.getDateCreation() != null && !inv.getDateCreation().isAfter(to)))
                .filter(inv -> searchLower == null || (inv.getNumeroFacture() != null
                        && inv.getNumeroFacture().toLowerCase(Locale.ROOT).contains(searchLower)))
                .toList();

        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), filtered.size());
        List<Facture> content = filtered.subList(start, end).stream()
                .map(this::toFacture)
                .toList();
        return new PageImpl<>(content, pageable, filtered.size());
    }

    private Page<InvoiceJpa> findAgentPagedInvoices(
            String agentId,
            PageRequest pageable,
            FactureStatus statut,
            TypeFacture type,
            FactureNature nature
    ) {
        if (statut != null && type != null && nature != null) {
            return jpaInvoiceRepository.findByAgentIdAndTypeAndStatutAndNature(agentId, type.name(), statut.name(), nature.name(), pageable);
        }
        if (statut != null && type != null) {
            return jpaInvoiceRepository.findByAgentIdAndTypeAndStatut(agentId, type.name(), statut.name(), pageable);
        }
        if (statut != null && nature != null) {
            return jpaInvoiceRepository.findByAgentIdAndStatutAndNature(agentId, statut.name(), nature.name(), pageable);
        }
        if (type != null && nature != null) {
            return jpaInvoiceRepository.findByAgentIdAndTypeAndNature(agentId, type.name(), nature.name(), pageable);
        }
        if (statut != null) {
            return jpaInvoiceRepository.findByAgentIdAndStatut(agentId, statut.name(), pageable);
        }
        if (type != null) {
            return jpaInvoiceRepository.findByAgentIdAndType(agentId, type.name(), pageable);
        }
        if (nature != null) {
            return jpaInvoiceRepository.findByAgentIdAndNature(agentId, nature.name(), pageable);
        }
        return jpaInvoiceRepository.findByAgentId(agentId, pageable);
    }

    private List<InvoiceJpa> findAgentInvoiceJpaListByFilters(
            String agentId,
            FactureStatus statut,
            TypeFacture type,
            FactureNature nature
    ) {
        PageRequest unpaged = PageRequest.of(0, Integer.MAX_VALUE, Sort.by(Sort.Direction.DESC, "dateCreation"));
        if (statut != null && type != null && nature != null) {
            return jpaInvoiceRepository.findByAgentIdAndTypeAndStatutAndNature(agentId, type.name(), statut.name(), nature.name(), unpaged).getContent();
        }
        if (statut != null && type != null) {
            return jpaInvoiceRepository.findByAgentIdAndTypeAndStatut(agentId, type.name(), statut.name(), unpaged).getContent();
        }
        if (statut != null && nature != null) {
            return jpaInvoiceRepository.findByAgentIdAndStatutAndNature(agentId, statut.name(), nature.name(), unpaged).getContent();
        }
        if (type != null && nature != null) {
            return jpaInvoiceRepository.findByAgentIdAndTypeAndNature(agentId, type.name(), nature.name(), unpaged).getContent();
        }
        if (statut != null) {
            return jpaInvoiceRepository.findByAgentIdAndStatut(agentId, statut.name(), unpaged).getContent();
        }
        if (type != null) {
            return jpaInvoiceRepository.findByAgentIdAndType(agentId, type.name(), unpaged).getContent();
        }
        if (nature != null) {
            return jpaInvoiceRepository.findByAgentIdAndNature(agentId, nature.name(), unpaged).getContent();
        }
        return jpaInvoiceRepository.findByAgentId(agentId, unpaged).getContent();
    }

    private PageRequest buildPageRequest(int page, int pageSize) {
        return PageRequest.of(
                Math.max(page, 0),
                Math.max(pageSize, 1),
                Sort.by(Sort.Direction.DESC, "dateCreation")
        );
    }

    private PagedResponse<FactureResponse> toPagedResponse(Page<Facture> facturePage) {
        return PagedResponse.<FactureResponse>builder()
                .content(facturePage.getContent().stream().map(FactureMapper::toResponse).toList())
                .page(facturePage.getNumber())
                .pageSize(facturePage.getSize())
                .totalElements(facturePage.getTotalElements())
                .totalPages(facturePage.getTotalPages())
                .hasNext(facturePage.hasNext())
                .hasPrevious(facturePage.hasPrevious())
                .build();
    }

    private FactureStatus parseStatut(String statut) {
        try {
            return FactureStatus.valueOf(normalizeFilterValue(statut));
        } catch (Exception e) {
            throw new IllegalArgumentException("Statut facture invalide : " + statut);
        }
    }

    private TypeFacture parseType(String type) {
        String normalized = normalizeFilterValue(type);
        if ("SALE".equals(normalized) || "VENTE_STOCK".equals(normalized)) {
            return TypeFacture.VENTE;
        }
        if ("PURCHASE".equals(normalized) || "ACHAT_STOCK".equals(normalized)) {
            return TypeFacture.ACHAT;
        }
        if ("PAYMENT".equals(normalized) || "REGLEMENT".equals(normalized)) {
            return TypeFacture.PAIEMENT;
        }
        try {
            return TypeFacture.valueOf(normalized);
        } catch (Exception e) {
            throw new IllegalArgumentException("Type facture invalide : " + type);
        }
    }

    private FactureNature parseNature(String nature) {
        try {
            return FactureNature.valueOf(normalizeFilterValue(nature));
        } catch (Exception e) {
            throw new IllegalArgumentException("Nature facture invalide : " + nature);
        }
    }

    private String normalizeFilterValue(String value) {
        return value == null
                ? ""
                : value.trim()
                    .replace('-', '_')
                    .replace(' ', '_')
                    .toUpperCase(Locale.ROOT);
    }

    private Page<InvoiceJpa> findPagedInvoicesSimple(
            PageRequest pageable,
            FactureStatus statut,
            TypeFacture type,
            FactureNature nature
    ) {
        if (statut != null && type != null && nature != null) {
            return jpaInvoiceRepository.findByTypeAndStatutAndNature(type.name(), statut.name(), nature.name(), pageable);
        }
        if (statut != null && type != null) {
            return jpaInvoiceRepository.findByTypeAndStatut(type.name(), statut.name(), pageable);
        }
        if (statut != null && nature != null) {
            return jpaInvoiceRepository.findByStatutAndNature(statut.name(), nature.name(), pageable);
        }
        if (type != null && nature != null) {
            return jpaInvoiceRepository.findByTypeAndNature(type.name(), nature.name(), pageable);
        }
        if (statut != null) {
            return jpaInvoiceRepository.findByStatut(statut.name(), pageable);
        }
        if (type != null) {
            return jpaInvoiceRepository.findByType(type.name(), pageable);
        }
        if (nature != null) {
            return jpaInvoiceRepository.findByNature(nature.name(), pageable);
        }
        return jpaInvoiceRepository.findAllByOrderByDateCreationDesc(pageable);
    }

    private List<InvoiceJpa> findInvoiceJpaListByFilters(
            FactureStatus statut,
            TypeFacture type,
            FactureNature nature
    ) {
        PageRequest unpaged = PageRequest.of(0, Integer.MAX_VALUE, Sort.by(Sort.Direction.DESC, "dateCreation"));
        if (statut != null && type != null && nature != null) {
            return jpaInvoiceRepository.findByTypeAndStatutAndNature(type.name(), statut.name(), nature.name(), unpaged).getContent();
        }
        if (statut != null && type != null) {
            return jpaInvoiceRepository.findByTypeAndStatut(type.name(), statut.name(), unpaged).getContent();
        }
        if (statut != null && nature != null) {
            return jpaInvoiceRepository.findByStatutAndNature(statut.name(), nature.name(), unpaged).getContent();
        }
        if (type != null && nature != null) {
            return jpaInvoiceRepository.findByTypeAndNature(type.name(), nature.name(), unpaged).getContent();
        }
        if (statut != null) {
            return jpaInvoiceRepository.findByStatut(statut.name(), unpaged).getContent();
        }
        if (type != null) {
            return jpaInvoiceRepository.findByType(type.name(), unpaged).getContent();
        }
        if (nature != null) {
            return jpaInvoiceRepository.findByNature(nature.name(), unpaged).getContent();
        }
        return jpaInvoiceRepository.findAllByOrderByDateCreationDesc(unpaged).getContent();
    }

    private LocalDateTime parseDateBound(String rawValue, boolean endOfDay) {
        if (!invoiceWorkflowSupport.hasText(rawValue)) {
            return null;
        }
        try {
            LocalDate date = LocalDate.parse(rawValue.trim());
            return endOfDay ? date.plusDays(1).atStartOfDay().minusNanos(1) : date.atStartOfDay();
        } catch (Exception ex) {
            throw new IllegalArgumentException("Date filtre facture invalide : " + rawValue);
        }
    }

    private String resolveContentTypeForDownload(String typeDocument, String documentName) {
        if ("PDF".equalsIgnoreCase(typeDocument)) {
            return "application/pdf";
        }

        if ("IMAGE".equalsIgnoreCase(typeDocument)) {
            String lowerName = documentName != null ? documentName.toLowerCase() : "";
            if (lowerName.endsWith(".png")) {
                return "image/png";
            }
            if (lowerName.endsWith(".webp")) {
                return "image/webp";
            }
            return "image/jpeg";
        }

        return "application/octet-stream";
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

    private Facture toFacture(InvoiceJpa inv) {
        if (inv == null) return null;
        List<ch.sghaier.mystocky.domain.entity.InvoiceLineJpa> lines = jpaInvoiceLineRepository.findByInvoice_Id(inv.getId());
        List<ch.sghaier.mystocky.domain.entity.InvoicePaymentJpa> payments = jpaInvoicePaymentRepository.findByInvoice_Id(inv.getId());
        List<ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa> returns = jpaInvoiceReturnRepository.findByInvoice_Id(inv.getId());
        Facture facture = invoiceMapper.toFacture(inv, lines, payments, returns);
        hydrateLedger(facture, paymentLedgerRepository.findByInvoice_IdOrderByCreatedAtAsc(inv.getId()));
        financialCorrections.findLatestByInvoiceId(inv.getId())
                .ifPresent(correction -> facture.appliquerMontantNetCorrige(correction.amountAfter()));
        return facture;
    }

    private void hydrateLedger(Facture facture, List<PaymentLedgerJpa> ledgers) {
        if (facture == null || ledgers == null || ledgers.isEmpty()) {
            return;
        }
        List<RemboursementFacture> refunds = ledgers.stream()
                .filter(l -> "REFUND".equals(l.getOperationType()))
                .map(l -> RemboursementFacture.builder()
                        .modePaiement(ModePaiement.valueOf(l.getMethod()))
                        .montant(l.resolvedAmount().negate())
                        .dateRemboursement(l.getCreatedAt())
                        .reference(l.getExternalRef())
                        .build())
                .collect(Collectors.toList());
        facture.setHistoriqueRemboursements(refunds);
    }

    private String normalizeLinkedPurchaseProductName(String productName) {
        return productName == null ? "" : productName.trim();
    }

    private boolean matchesLinkedPurchaseInvoice(
            Facture facture,
            String produitId,
            String normalizedProductName
    ) {
        if (facture == null || facture.getLignes() == null) {
            return false;
        }
        String targetId = produitId == null ? "" : produitId.trim();
        String targetName = normalizedProductName == null ? "" : normalizedProductName.trim();
        boolean checkId = !targetId.isBlank();
        boolean checkName = !targetName.isBlank() && !checkId;
        for (LigneFacture line : facture.getLignes()) {
            if (line == null) continue;
            if (checkId && targetId.equals(line.getProduitId() != null ? line.getProduitId().trim() : "")) {
                return true;
            }
            if (checkName && line.getNomProduit() != null
                    && line.getNomProduit().toLowerCase(java.util.Locale.ROOT).contains(targetName.toLowerCase(java.util.Locale.ROOT))) {
                return true;
            }
        }
        return false;
    }
}
