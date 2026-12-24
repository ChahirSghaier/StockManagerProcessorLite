package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceReturnAmountCalculator;
import ch.sghaier.mystocky.sales.domain.invoice.InvoiceReturnCreditCalculator;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.PurchaseInvoiceReturnService;
import ch.sghaier.mystocky.services.CompanyConfigService;
import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.domain.stock.application.StockWorkflowFacade;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockLocationRepository;
import ch.sghaier.mystocky.domain.location.LocationKind;
import ch.sghaier.mystocky.dto.stock.StockEntryRequest;
import ch.sghaier.mystocky.dto.stock.StockExitRequest;
import ch.sghaier.mystocky.services.stock.SalesStockLocationResolver;
import ch.sghaier.mystocky.returns.internal.InvoiceReturnStockLinkService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class InvoiceReturnService {

    private final InvoiceWriteService invoiceWriteService;
    private final FactureTotalsService factureTotalsService;
    private final FactureTaxService factureTaxService;
    private final StockWorkflowFacade stockWorkflowFacade;
    private final NotificationService notificationService;
    private final InvoiceWorkflowSupport invoiceWorkflowSupport;
    private final AgentDailySessionService dailySessionService;
    private final JpaInvoiceRepository jpaInvoiceRepository;
    private final JpaInvoiceLineRepository jpaInvoiceLineRepository;
    private final JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    private final JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    private final InvoiceMapper invoiceMapper;
    private final SalesStockLocationResolver salesStockLocationResolver;
    private final JpaStockLocationRepository stockLocationRepository;
    private final CompanyConfigService companyConfigService;
    private final PurchaseInvoiceReturnService purchaseInvoiceReturnService;
    private final InvoiceReturnStockLinkService invoiceReturnStockLinkService;

    @Transactional
    public FactureResponse enregistrerRetour(String factureId, RetourFactureRequest request, String userId) {
        Facture facture = loadFacture(factureId);
        if (TypeFacture.ACHAT.equals(facture.getType())) {
            return FactureMapper.toResponse(purchaseInvoiceReturnService.create(new CreateInvoiceReturnCommand(
                    factureId,
                    request.getProduitId(),
                    request.getUnite(),
                    request.getQuantite() == null ? null : BigDecimal.valueOf(request.getQuantite()),
                    request.getLigneIndex(),
                    request.getLocalisation(),
                    request.getMotif(),
                    userId,
                    request.getIdempotencyKey())));
        }

        assertRetourAllowed(facture);

        RetourCommandResult commandResult = enregistrerRetour(facture, request, userId);

        invoiceWorkflowSupport.refreshFactureNature(facture);
        invoiceWorkflowSupport.refreshEInvoiceSignature(facture, userId, "FACTURE_WORKFLOW");
        invoiceWriteService.writeInvoice(facture);

        dailySessionService.recordReturn(userId);
        notifyFactureReturned(facture, userId, commandResult.quantite(), commandResult.unite());
        if (commandResult.hasAvoir()) {
            notifyAvoirGenerated(facture, userId, commandResult.montantAvoir(), commandResult.avoirNumero());
        }

        return FactureMapper.toResponse(facture);
    }

    @Transactional
    public FactureResponse annulerRetour(String factureId, String retourId, String motif, String userId) {
        Facture facture = loadFacture(factureId);
        if (TypeFacture.ACHAT.equals(facture.getType())) {
            return FactureMapper.toResponse(purchaseInvoiceReturnService.cancel(
                    new CancelInvoiceReturnCommand(factureId, retourId, motif, userId)));
        }

        assertRetourCancellationAllowed(facture);

        RetourCommandResult commandResult = annulerRetour(
                facture,
                retourId,
                normalizeMotifAnnulationRetour(motif),
                userId
        );

        invoiceWorkflowSupport.refreshFactureNature(facture);
        invoiceWorkflowSupport.refreshEInvoiceSignature(facture, userId, "FACTURE_WORKFLOW");
        invoiceWriteService.writeInvoice(facture);

        notifyRetourCancellation(facture, userId, commandResult.quantite(), commandResult.unite(), commandResult.motif());
        return FactureMapper.toResponse(facture);
    }

    private RetourCommandResult enregistrerRetour(Facture facture, RetourFactureRequest request, String userId) {
        String produitId = normalizeRequiredField(request.getProduitId(), "Produit retour");
        String unite = normalizeRequiredField(request.getUnite(), "Unite retour");
        BigDecimal qtyRetour = toPositiveQuantity(request.getQuantite(), "Quantite retour");

        ResolvedReturnLine resolved = resolveLineForReturn(facture, produitId, unite, request.getLigneIndex());
        LigneFacture lineReference = resolved.line();
        String effectiveReturnLocation = invoiceWorkflowSupport.trimToNull(request.getLocalisation()) != null
                ? invoiceWorkflowSupport.trimToNull(request.getLocalisation())
                : invoiceWorkflowSupport.trimToNull(lineReference.getLocalisation());

        if (effectiveReturnLocation == null) {
            throw new ConflictException("Emplacement retour obligatoire pour remettre le stock sur le bon emplacement");
        }

        BigDecimal qtyVendue = toPositiveQuantity(lineReference.getQuantite(), "Quantite vendue sur la ligne");
        if (qtyRetour.compareTo(qtyVendue) > 0) {
            throw new ConflictException(
                    "Quantite retour invalide: maximum autorise " + qtyVendue.toPlainString() + " " + unite
            );
        }

        boolean achat = TypeFacture.ACHAT.equals(facture.getType());
        if (!achat) {
            assertCumulativeReturnGuard(facture, resolved, produitId, unite, qtyRetour);
        }

        String returnId = UUID.randomUUID().toString();
        // Supplier invoice returns affect stock immediately; customer stock receipt
        // is recorded later by the linked physical return workflow.
        if (achat) {
            String resolvedLocation = resolveNonStockLocation(effectiveReturnLocation);
            stockWorkflowFacade.exit(new StockExitRequest(
                    produitId,
                    resolvedLocation,
                    qtyRetour.doubleValue(),
                    unite,
                    "RETURN",
                    returnId,
                    "supplier-return: invoice:" + facture.getNumeroFacture() + " user:" + userId
            ));
        }

        BigDecimal unitPrice = invoiceWorkflowSupport.safeAmount(lineReference.getPrixUnitaire());

        if (achat) {
            BigDecimal qtyRemaining = qtyVendue.subtract(qtyRetour);
            if (qtyRemaining.compareTo(BigDecimal.ZERO) == 0) {
                facture.getLignes().remove(resolved.index());
            } else {
                lineReference.setQuantite(qtyRemaining.doubleValue());
                lineReference.setSousTotal(invoiceWorkflowSupport.computeSousTotal(unitPrice, qtyRemaining));
            }
        }

        InvoiceReturnAmountCalculator.Amounts returnAmounts = computeReturnAmounts(lineReference, qtyRetour);
        BigDecimal montantHtRetour = returnAmounts.totalHt();
        BigDecimal montantTvaRetour = returnAmounts.tax();
        BigDecimal montantTtcRetour = returnAmounts.totalTtc();

        if (achat) {
            factureTaxService.prepareForPersistedFacture(facture);
            factureTotalsService.refreshPersistentTotals(facture);
        }

        BigDecimal montantAvoir = BigDecimal.ZERO.setScale(3, java.math.RoundingMode.HALF_UP);
        String avoirNumero = null;
        // Avoir generation only for sales returns (VENTE), not for supplier returns (ACHAT)
        if (TypeFacture.VENTE.equals(facture.getType())) {
            montantAvoir = InvoiceReturnCreditCalculator.incrementalCredit(facture, montantTtcRetour);
            if (montantAvoir.compareTo(BigDecimal.ZERO) > 0) {
                avoirNumero = generateAvoirNumero(facture);
            }
        }

        if (facture.getHistoriqueRetours() == null) {
            facture.setHistoriqueRetours(new ArrayList<>());
        }

        facture.getHistoriqueRetours().add(RetourFacture.builder()
                .id(returnId)
                .ligneIndex(resolved.index())
                .stockMovementApplied(achat)
                .produitId(produitId)
                .nomProduit(lineReference.getNomProduit())
                .unite(unite)
                .quantite(qtyRetour.doubleValue())
                .localisation(effectiveReturnLocation)
                .prixUnitaire(unitPrice)
                .montantHtRetour(montantHtRetour)
                .montantTvaRetour(montantTvaRetour)
                .montantTtcRetour(montantTtcRetour)
                .tvaApplicable(returnAmounts.taxable())
                .tauxTva(returnAmounts.taxRate())
                .prixTtcSaisi(returnAmounts.taxIncluded())
                .avoirNumero(avoirNumero)
                .montantAvoir(montantAvoir)
                .motif(invoiceWorkflowSupport.trimToNull(request.getMotif()))
                .userId(userId)
                .dateRetour(LocalDateTime.now())
                .actif(true)
                .build());

        facture.setStatut(achat
                ? invoiceWorkflowSupport.resolveStatusAfterTotalsRecomputed(facture)
                : resolveFrozenSalesStatus(facture));
        facture.setDateModification(LocalDateTime.now());

        return new RetourCommandResult(qtyRetour, unite, montantAvoir, avoirNumero, invoiceWorkflowSupport.trimToNull(request.getMotif()));
    }

    private RetourCommandResult annulerRetour(Facture facture, String retourId, String motif, String userId) {
        String normalizedRetourId = normalizeRequiredField(retourId, "retourId");
        RetourFacture retour = resolveActiveRetour(facture, normalizedRetourId);

        String produitId = normalizeRequiredField(retour.getProduitId(), "produitId retour");
        String unite = normalizeRequiredField(retour.getUnite(), "unite retour");
        BigDecimal qtyRetour = toPositiveQuantity(retour.getQuantite(), "Quantite retour");
        BigDecimal prixUnitaire = invoiceWorkflowSupport.safeAmount(retour.getPrixUnitaire());
        String returnLocation = invoiceWorkflowSupport.trimToNull(retour.getLocalisation());

        // Reverse the invoice return's own stock movement when one was applied.
        // New sales returns are financial-only and are linked to a separate stock receipt.
        String operationRef = normalizeRequiredField(retour.getId(), "returnId");
        if (Boolean.FALSE.equals(retour.getStockMovementApplied())) {
            invoiceReturnStockLinkService.assertFinancialReturnCanBeCancelled(operationRef);
        } else {
            if (TypeFacture.ACHAT.equals(facture.getType())) {
                stockWorkflowFacade.entry(new StockEntryRequest(
                        produitId,
                        returnLocation,
                        qtyRetour.doubleValue(),
                        unite,
                        "RETURN_CANCELLATION",
                        operationRef,
                        "supplier-return-cancel: invoice:" + facture.getNumeroFacture() + " user:" + userId
                ));
            } else {
                String resolvedLocation = resolveNonStockLocation(returnLocation);
                stockWorkflowFacade.exit(new StockExitRequest(
                        produitId,
                        resolvedLocation,
                        qtyRetour.doubleValue(),
                        unite,
                        "RETURN_CANCELLATION",
                        operationRef,
                        "customer-return-cancel: invoice:" + facture.getNumeroFacture() + " user:" + userId
                ));
            }
        }

        if (facture.getLignes() == null) {
            facture.setLignes(new ArrayList<>());
        }

        if (TypeFacture.ACHAT.equals(facture.getType())) {
            LigneFacture targetLine = findExistingLineForReturnCancellation(
                    facture.getLignes(),
                    produitId,
                    unite,
                    returnLocation,
                    prixUnitaire
            );

            if (targetLine == null) {
                facture.getLignes().add(LigneFacture.builder()
                        .produitId(produitId)
                        .nomProduit(retour.getNomProduit())
                        .quantite(qtyRetour.doubleValue())
                        .unite(unite)
                        .localisation(returnLocation)
                        .prixUnitaire(prixUnitaire)
                        .sousTotal(invoiceWorkflowSupport.computeSousTotal(prixUnitaire, qtyRetour))
                        .tvaApplicable(retour.getTvaApplicable())
                        .tauxTva(retour.getTauxTva())
                        .prixTtcSaisi(retour.getPrixTtcSaisi())
                        .build());
            } else {
                BigDecimal existingQty = targetLine.getQuantite() == null
                        ? BigDecimal.ZERO
                        : BigDecimal.valueOf(targetLine.getQuantite());
                BigDecimal updatedQty = existingQty.add(qtyRetour);
                targetLine.setQuantite(updatedQty.doubleValue());
                targetLine.setSousTotal(invoiceWorkflowSupport.computeSousTotal(targetLine.getPrixUnitaire(), updatedQty));
                if (targetLine.getLocalisation() == null && returnLocation != null) {
                    targetLine.setLocalisation(returnLocation);
                }
                if (targetLine.getTvaApplicable() == null && retour.getTvaApplicable() != null) {
                    targetLine.setTvaApplicable(retour.getTvaApplicable());
                }
                if (targetLine.getTauxTva() == null && retour.getTauxTva() != null) {
                    targetLine.setTauxTva(retour.getTauxTva());
                }
                if (targetLine.getPrixTtcSaisi() == null && retour.getPrixTtcSaisi() != null) {
                    targetLine.setPrixTtcSaisi(retour.getPrixTtcSaisi());
                }
            }
        }

        retour.setActif(false);
        retour.setAnnuleParUserId(userId);
        retour.setMotifAnnulation(motif);
        retour.setDateAnnulation(LocalDateTime.now());
        if (invoiceWorkflowSupport.safeAmount(retour.getMontantAvoir()).compareTo(BigDecimal.ZERO) > 0) {
            retour.setMontantAvoir(BigDecimal.ZERO);
            retour.setAvoirNumero(null);
        }

        if (TypeFacture.ACHAT.equals(facture.getType())) {
            factureTaxService.prepareForPersistedFacture(facture);
            factureTotalsService.refreshPersistentTotals(facture);
        }
        facture.setStatut(TypeFacture.ACHAT.equals(facture.getType())
                ? invoiceWorkflowSupport.resolveStatusAfterTotalsRecomputed(facture)
                : resolveFrozenSalesStatus(facture));
        facture.setDateModification(LocalDateTime.now());

        return new RetourCommandResult(qtyRetour, unite, BigDecimal.ZERO, null, motif);
    }

    private Facture loadFacture(String factureId) {
        var inv = jpaInvoiceRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable : " + factureId));
        var lines = jpaInvoiceLineRepository.findByInvoice_Id(factureId);
        var payments = jpaInvoicePaymentRepository.findByInvoice_Id(factureId);
        var returns = jpaInvoiceReturnRepository.findByInvoice_Id(factureId);
        return invoiceMapper.toFacture(inv, lines, payments, returns);
    }

    private void assertRetourAllowed(Facture facture) {
        if (facture == null) {
            return;
        }

        if (!TypeFacture.VENTE.equals(facture.getType()) && !TypeFacture.ACHAT.equals(facture.getType())) {
            throw new ConflictException("Retour de quantite autorise uniquement pour une facture de VENTE ou ACHAT");
        }

        if (FactureStatus.ANNULEE.equals(facture.getStatut())) {
            throw new ConflictException("Facture annulee: retour impossible");
        }

        if (FactureStatus.EN_ATTENTE.equals(facture.getStatut())) {
            throw new ConflictException("Facture EN_ATTENTE: retour impossible tant que la facture n'est pas validee");
        }
    }

    private void assertRetourCancellationAllowed(Facture facture) {
        if (facture == null) {
            return;
        }

        if (!TypeFacture.VENTE.equals(facture.getType()) && !TypeFacture.ACHAT.equals(facture.getType())) {
            throw new ConflictException("Annulation retour autorisee uniquement pour une facture de VENTE ou ACHAT");
        }

        if (FactureStatus.ANNULEE.equals(facture.getStatut())) {
            throw new ConflictException("Facture annulee: annulation retour impossible");
        }

        if (FactureStatus.EN_ATTENTE.equals(facture.getStatut())) {
            throw new ConflictException("Facture EN_ATTENTE: annulation retour impossible");
        }

        if (facture.getHistoriqueRetours() == null || facture.getHistoriqueRetours().isEmpty()) {
            throw new ConflictException("Aucun retour enregistre pour cette facture");
        }
    }

    private ResolvedReturnLine resolveLineForReturn(Facture facture, String produitId, String unite, Integer ligneIndex) {
        List<LigneFacture> lignes = facture != null ? facture.getLignes() : List.of();
        if (lignes == null || lignes.isEmpty()) {
            throw new ConflictException("Aucune ligne disponible pour enregistrer le retour");
        }

        if (ligneIndex != null) {
            if (ligneIndex < 0 || ligneIndex >= lignes.size()) {
                throw new ConflictException("ligneIndex invalide: " + ligneIndex);
            }

            LigneFacture indexedLine = lignes.get(ligneIndex);
            if (indexedLine == null) {
                throw new ConflictException("Ligne facture introuvable pour ligneIndex " + ligneIndex);
            }

            String indexedProduitId = normalizeRequiredField(indexedLine.getProduitId(), "produitId ligne facture");
            String indexedUnite = normalizeRequiredField(indexedLine.getUnite(), "unite ligne facture");
            if (!indexedProduitId.equals(produitId) || !indexedUnite.equals(unite)) {
                throw new ConflictException(
                        "ligneIndex ne correspond pas au produit/unite demandes (" + produitId + "/" + unite + ")"
                );
            }

            return new ResolvedReturnLine(indexedLine, ligneIndex);
        }

        List<Integer> matchingIndexes = new ArrayList<>();
        for (int i = 0; i < lignes.size(); i++) {
            LigneFacture line = lignes.get(i);
            if (line == null) {
                continue;
            }

            String lineProduitId = line.getProduitId() != null ? line.getProduitId().trim() : "";
            String lineUnite = line.getUnite() != null ? line.getUnite().trim() : "";
            if (produitId.equals(lineProduitId) && unite.equals(lineUnite)) {
                matchingIndexes.add(i);
            }
        }

        if (matchingIndexes.isEmpty()) {
            throw new ConflictException("Ligne facture introuvable pour le produit " + produitId + " et l'unite " + unite);
        }

        if (matchingIndexes.size() > 1) {
            throw new ConflictException(
                    "Plusieurs lignes correspondent a " + produitId + " / " + unite + ". Renseigner ligneIndex."
            );
        }

        int resolvedIndex = matchingIndexes.get(0);
        return new ResolvedReturnLine(lignes.get(resolvedIndex), resolvedIndex);
    }

    private void assertCumulativeReturnGuard(
            Facture facture,
            ResolvedReturnLine resolved,
            String produitId,
            String unite,
            BigDecimal qtyRetour
    ) {
        LigneFacture line = resolved.line();
        BigDecimal qtyVendue = toPositiveQuantity(line.getQuantite(), "Quantite vendue sur la ligne");
        List<LigneFacture> lines = facture.getLignes() != null ? facture.getLignes() : List.of();
        List<BigDecimal> returnedByLine = new ArrayList<>(lines.size());
        for (int i = 0; i < lines.size(); i++) {
            returnedByLine.add(BigDecimal.ZERO);
        }

        BigDecimal linePrice = invoiceWorkflowSupport.safeAmount(line.getPrixUnitaire());
        List<RetourFacture> legacyReturns = new ArrayList<>();
        if (facture.getHistoriqueRetours() != null) {
            for (RetourFacture retour : facture.getHistoriqueRetours()) {
                if (!isRetourActif(retour) || !matchesReturnDimensions(retour, produitId, unite, linePrice)) {
                    continue;
                }

                BigDecimal returnedQuantity = toPositiveQuantity(retour.getQuantite(), "Quantite retour");
                Integer historicalIndex = retour.getLigneIndex();
                if (historicalIndex == null) {
                    legacyReturns.add(retour);
                    continue;
                }
                if (historicalIndex < 0 || historicalIndex >= lines.size()
                        || !matchesLineDimensions(lines.get(historicalIndex), produitId, unite, linePrice)) {
                    throw historicalReturnConflict(produitId, unite);
                }

                BigDecimal indexedTotal = returnedByLine.get(historicalIndex).add(returnedQuantity);
                BigDecimal indexedCapacity = toPositiveQuantity(
                        lines.get(historicalIndex).getQuantite(), "Quantite vendue sur la ligne");
                if (indexedTotal.compareTo(indexedCapacity) > 0) {
                    throw historicalReturnConflict(produitId, unite);
                }
                returnedByLine.set(historicalIndex, indexedTotal);
            }
        }

        legacyReturns.sort(Comparator
                .comparing(RetourFacture::getDateRetour, Comparator.nullsFirst(Comparator.naturalOrder()))
                .thenComparing(RetourFacture::getId, Comparator.nullsFirst(Comparator.naturalOrder())));
        for (RetourFacture legacyReturn : legacyReturns) {
            BigDecimal remainingLegacyQuantity = toPositiveQuantity(legacyReturn.getQuantite(), "Quantite retour");
            for (int i = 0; i < lines.size() && remainingLegacyQuantity.signum() > 0; i++) {
                LigneFacture candidate = lines.get(i);
                if (!matchesLineDimensions(candidate, produitId, unite, linePrice)) {
                    continue;
                }
                BigDecimal capacity = toPositiveQuantity(candidate.getQuantite(), "Quantite vendue sur la ligne");
                BigDecimal available = capacity.subtract(returnedByLine.get(i));
                BigDecimal allocated = remainingLegacyQuantity.min(available.max(BigDecimal.ZERO));
                returnedByLine.set(i, returnedByLine.get(i).add(allocated));
                remainingLegacyQuantity = remainingLegacyQuantity.subtract(allocated);
            }
            if (remainingLegacyQuantity.signum() > 0) {
                throw historicalReturnConflict(produitId, unite);
            }
        }

        BigDecimal totalRetour = returnedByLine.get(resolved.index()).add(qtyRetour);
        if (totalRetour.compareTo(qtyVendue) > 0) {
            throw new ConflictException(
                    "Quantite retour invalide pour la ligne " + resolved.index() + ": cumul des retours ("
                            + totalRetour.toPlainString()
                            + " " + unite + ") depasse la quantite vendue " + qtyVendue.toPlainString()
            );
        }
    }

    private boolean matchesReturnDimensions(RetourFacture retour, String produitId, String unite, BigDecimal linePrice) {
        return produitId.equals(trimToEmpty(retour.getProduitId()))
                && unite.equals(trimToEmpty(retour.getUnite()))
                && invoiceWorkflowSupport.safeAmount(retour.getPrixUnitaire()).compareTo(linePrice) == 0;
    }

    private boolean matchesLineDimensions(LigneFacture line, String produitId, String unite, BigDecimal linePrice) {
        return line != null
                && produitId.equals(trimToEmpty(line.getProduitId()))
                && unite.equals(trimToEmpty(line.getUnite()))
                && invoiceWorkflowSupport.safeAmount(line.getPrixUnitaire()).compareTo(linePrice) == 0;
    }

    private String trimToEmpty(String value) {
        return value != null ? value.trim() : "";
    }

    private ConflictException historicalReturnConflict(String produitId, String unite) {
        return new ConflictException(
                "Historique de retours incoherent pour " + produitId + " / " + unite
                        + ": les quantites depassent la capacite des lignes facture correspondantes"
        );
    }

    private FactureStatus resolveFrozenSalesStatus(Facture facture) {
        BigDecimal montantPaye = invoiceWorkflowSupport.safeAmount(facture != null ? facture.getMontantPaye() : null);
        if (montantPaye.compareTo(BigDecimal.ZERO) <= 0) {
            return FactureStatus.VALIDEE;
        }

        BigDecimal valeurFinale = remainingTtcAfterActiveReturns(facture, BigDecimal.ZERO);
        if (montantPaye.compareTo(valeurFinale) >= 0) {
            return FactureStatus.PAYEE;
        }

        return FactureStatus.PARTIELLEMENT_PAYEE;
    }

    private BigDecimal remainingTtcAfterActiveReturns(Facture facture, BigDecimal incomingRetourTtc) {
        BigDecimal ttcFige = invoiceWorkflowSupport.safeAmount(facture != null ? facture.getMontantTTC() : null);
        BigDecimal retourne = incomingRetourTtc != null ? incomingRetourTtc : BigDecimal.ZERO;
        if (facture.getHistoriqueRetours() != null) {
            for (RetourFacture retour : facture.getHistoriqueRetours()) {
                if (isRetourActif(retour)) {
                    retourne = retourne.add(invoiceWorkflowSupport.safeAmount(retour.getMontantTtcRetour()));
                }
            }
        }
        return ttcFige.subtract(retourne).max(BigDecimal.ZERO);
    }

    private RetourFacture resolveActiveRetour(Facture facture, String retourId) {
        if (facture == null || facture.getHistoriqueRetours() == null || facture.getHistoriqueRetours().isEmpty()) {
            throw new ConflictException("Aucun retour enregistre pour cette facture");
        }

        for (RetourFacture retour : facture.getHistoriqueRetours()) {
            if (retour == null) {
                continue;
            }

            String id = retour.getId() != null ? retour.getId().trim() : "";
            if (!id.equals(retourId)) {
                continue;
            }

            if (!isRetourActif(retour)) {
                throw new ConflictException("Retour deja annule : " + retourId);
            }

            return retour;
        }

        throw new NotFoundException("Retour introuvable : " + retourId);
    }

    private LigneFacture findExistingLineForReturnCancellation(
            List<LigneFacture> lignes,
            String produitId,
            String unite,
            String localisation,
            BigDecimal prixUnitaire
    ) {
        if (lignes == null || lignes.isEmpty()) {
            return null;
        }

        String expectedLocation = invoiceWorkflowSupport.trimToNull(localisation);

        for (LigneFacture line : lignes) {
            if (line == null) {
                continue;
            }

            String lineProduitId = line.getProduitId() != null ? line.getProduitId().trim() : "";
            String lineUnite = line.getUnite() != null ? line.getUnite().trim() : "";
            if (!produitId.equals(lineProduitId) || !unite.equals(lineUnite)) {
                continue;
            }

            if (!invoiceWorkflowSupport.sameLocation(expectedLocation, invoiceWorkflowSupport.trimToNull(line.getLocalisation()))) {
                continue;
            }

            BigDecimal linePrice = invoiceWorkflowSupport.safeAmount(line.getPrixUnitaire());
            BigDecimal expectedPrice = invoiceWorkflowSupport.safeAmount(prixUnitaire);
            if (linePrice.compareTo(expectedPrice) == 0) {
                return line;
            }
        }

        for (LigneFacture line : lignes) {
            if (line == null) {
                continue;
            }

            String lineProduitId = line.getProduitId() != null ? line.getProduitId().trim() : "";
            String lineUnite = line.getUnite() != null ? line.getUnite().trim() : "";
            if (produitId.equals(lineProduitId)
                    && unite.equals(lineUnite)
                    && invoiceWorkflowSupport.sameLocation(expectedLocation, invoiceWorkflowSupport.trimToNull(line.getLocalisation()))) {
                return line;
            }
        }

        return null;
    }

    private InvoiceReturnAmountCalculator.Amounts computeReturnAmounts(
            LigneFacture lineReference, BigDecimal qtyRetour) {
        return InvoiceReturnAmountCalculator.calculate(
                lineReference != null ? lineReference.getPrixUnitaire() : null,
                qtyRetour,
                lineReference != null ? lineReference.getTvaApplicable() : Boolean.FALSE,
                lineReference != null ? lineReference.getTauxTva() : BigDecimal.ZERO,
                lineReference != null ? lineReference.getPrixTtcSaisi() : Boolean.FALSE
        );
    }

    private BigDecimal toPositiveQuantity(Double quantity, String label) {
        BigDecimal value = quantity == null ? BigDecimal.ZERO : BigDecimal.valueOf(quantity);
        if (value.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ConflictException(label + " invalide");
        }
        return value;
    }

    private String normalizeRequiredField(String value, String label) {
        String normalized = value == null ? "" : value.trim();
        if (normalized.isEmpty()) {
            throw new ConflictException(label + " obligatoire");
        }
        return normalized;
    }

    private String normalizeMotifAnnulationRetour(String motif) {
        if (!invoiceWorkflowSupport.hasText(motif)) {
            return "Annulation du retour";
        }
        return motif.trim();
    }

    private String resolveNonStockLocation(String locationCode) {
        return salesStockLocationResolver.resolveToStorageArea(locationCode);
    }

    private boolean isRetourActif(RetourFacture retour) {
        return retour != null && !Boolean.FALSE.equals(retour.getActif());
    }

    private String generateAvoirNumero(Facture facture) {
        String invoiceNumber = invoiceWorkflowSupport.hasText(facture.getNumeroFacture())
                ? facture.getNumeroFacture().trim()
                : "FACTURE";
        return "AV-" + invoiceWorkflowSupport.sanitizeFileName(invoiceNumber) + "-" + System.currentTimeMillis();
    }

    private void notifyFactureReturned(Facture facture, String userId, BigDecimal qtyRetour, String unite) {
        if (facture == null) {
            return;
        }

        String qtyLabel = qtyRetour == null ? "0" : qtyRetour.toPlainString();
        String unitLabel = invoiceWorkflowSupport.hasText(unite) ? unite.trim() : "unite";
        String message = "Retour de stock enregistre: " + qtyLabel + " " + unitLabel + ".";
        notificationService.createFactureReturnedAlert(userId, facture.getNumeroFacture(), message);
    }

    private void notifyAvoirGenerated(Facture facture, String userId, BigDecimal montantAvoir, String avoirNumero) {
        if (facture == null || montantAvoir == null || montantAvoir.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        String numberLabel = invoiceWorkflowSupport.hasText(avoirNumero) ? " [" + avoirNumero + "]" : "";
        String message = "Avoir genere: " + montantAvoir.toPlainString() + " " + companyConfigService.getCurrency() + numberLabel + ".";
        notificationService.createFactureReturnedAlert(userId, facture.getNumeroFacture(), message);
    }

    private void notifyRetourCancellation(
            Facture facture,
            String userId,
            BigDecimal qtyRetour,
            String unite,
            String motif
    ) {
        if (facture == null) {
            return;
        }

        String qtyLabel = qtyRetour == null ? "0" : qtyRetour.toPlainString();
        String unitLabel = invoiceWorkflowSupport.hasText(unite) ? unite.trim() : "unite";
        String message = "Annulation retour: " + qtyLabel + " " + unitLabel + ".";
        if (invoiceWorkflowSupport.hasText(motif)) {
            message = message + " Motif: " + motif.trim();
        }

        notificationService.createFactureReturnedAlert(userId, facture.getNumeroFacture(), message);
    }

    private record ResolvedReturnLine(
            LigneFacture line,
            int index
    ) {
    }

    private record RetourCommandResult(
            BigDecimal quantite,
            String unite,
            BigDecimal montantAvoir,
            String avoirNumero,
            String motif
    ) {
        private boolean hasAvoir() {
            return montantAvoir != null && montantAvoir.compareTo(BigDecimal.ZERO) > 0;
        }
    }

}
