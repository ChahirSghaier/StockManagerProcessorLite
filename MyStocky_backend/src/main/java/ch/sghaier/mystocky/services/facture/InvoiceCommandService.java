package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FacturePartyRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.domain.invoice.integration.stock.InvoiceStockPort;
import ch.sghaier.mystocky.services.facture.FactureStockState;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.NouveauProduitFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.repositories.FactureRepository;
import ch.sghaier.mystocky.utilities.MoneyUtils;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class InvoiceCommandService {

    private static final Pattern MATRICULE_FISCAL_PATTERN = Pattern.compile("^[A-Z0-9][A-Z0-9./-]{2,31}$");

    private final FactureRepository factureRepository;
    private final FactureProcessorFactory processorFactory;
    private final FactureAdapterService adapterService;
    private final FactureTotalsService factureTotalsService;
    private final FactureTaxService factureTaxService;
    private final FactureNumberingService factureNumberingService;
    private final InvoiceWorkflowSupport invoiceWorkflowSupport;
    private final MessageSource msg;

    private String t(String code, Object... args) {
        return msg.getMessage(code, args, code, LocaleContextHolder.getLocale());
    }
    private final InvoicePaymentService invoicePaymentService;
    private final InvoiceReturnService invoiceReturnService;
    private final AgentDailySessionService dailySessionService;
    private final CurrentUserProvider currentUserProvider;
    private final InvoiceWriteService invoiceWriteService;
    private final InvoiceStockPort invoiceStockPort;
    private final InvoiceSupplierResolver invoiceSupplierResolver;
    private final InvoiceCustomerResolver invoiceCustomerResolver;

    @Transactional
    public FactureResponse create(CreateFactureRequest request, String userId) {
        return creerEtTraiterFacture(request, userId);
    }

    @Transactional
    public FactureResponse creerEtTraiterFacture(CreateFactureRequest request, String userId) {
        normalizeAndValidateCoreRequest(request);
        assertCreationTypeAllowed(request.getTypeFacture());
        request.setNumeroFacture(factureNumberingService.resolveNumeroFactureForCreate(request));
        validateRequestLignesForType(request);
        ensureNumeroFactureUnique(request.getNumeroFacture(), null);

        boolean creationEnAttente = Boolean.TRUE.equals(request.getCreationEnAttente());
        Facture facture = adapterService.toFacture(request, userId);
        invoiceCustomerResolver.resolve(facture);
        resolveAndSetSupplier(facture, request);
        resolveAndSetSessionId(facture, userId, creationEnAttente);
        factureTaxService.prepareForPersistedFacture(facture);
        factureTotalsService.refreshPersistentTotals(facture);
        invoiceWorkflowSupport.refreshFactureNature(facture);

        if (!creationEnAttente && TypeFacture.ACHAT.equals(facture.getType())) {
            invoiceStockPort.applyInvoiceStockSync(null, invoiceStockPort.snapshot(facture), userId);
            facture.marquerCommeValidee(userId);
        } else if (!creationEnAttente) {
            FactureProcessor processor = processorFactory.getProcessor(facture.getType());
            processor.validateBeforePayment(facture, userId);
        }

        invoiceWorkflowSupport.refreshEInvoiceSignature(facture, userId, "FACTURE_WORKFLOW");
        invoiceWriteService.writeInvoice(facture);
        recordDailySaleIfNeeded(facture, userId);
        return FactureMapper.toResponse(facture);
    }

    @Transactional
    public FactureResponse updateFacture(String factureId, CreateFactureRequest request, String userId) {
        Facture facture = factureRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException(t("invoice.not_found") + factureId));

        assertInvoiceEditable(facture);
        normalizeAndValidateCoreRequest(request);
        assertCreationTypeAllowed(request.getTypeFacture());
        request.setNumeroFacture(factureNumberingService.resolveNumeroFactureForUpdate(request, facture));
        validateRequestLignesForType(request);

        ensureNumeroFactureUnique(request.getNumeroFacture(), factureId);
        adapterService.updateFacture(facture, request, userId);
        invoiceCustomerResolver.resolve(facture);
        resolveAndSetSupplier(facture, request);
        factureTaxService.prepareForPersistedFacture(facture);
        factureTotalsService.refreshPersistentTotals(facture);
        invoiceWorkflowSupport.refreshFactureNature(facture);

        invoiceWorkflowSupport.refreshEInvoiceSignature(facture, userId, "FACTURE_WORKFLOW");
        invoiceWriteService.writeInvoice(facture);

        return FactureMapper.toResponse(facture);
    }

    @Transactional
    public FactureResponse ajouterLigne(String factureId, LigneFactureRequest request, String userId) {
        Facture facture = factureRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException(t("invoice.not_found") + factureId));

        assertInvoiceEditable(facture);
        validateLigneRequestForVenteIfNeeded(facture.getType(), request, 1);

        LigneFacture ligne = new LigneFacture();
        ligne.setProduitId(request.getProduitId());
        ligne.setNomProduit(request.getNomProduit());
        ligne.setQuantite(request.getQuantite());
        ligne.setUnite(request.getUnite());
        ligne.setLocalisation(request.getLocalisation());
        ligne.setPrixUnitaire(request.getPrixUnitaire());
        ligne.setSousTotal(MoneyUtils.mul(request.getPrixUnitaire(), request.getQuantite()));
        ligne.setNouveauProduit(NouveauProduitFacture.fromRequest(request.getNouveauProduit()));

        facture.ajouterLigne(ligne);
        facture.setLegacyFinancialSnapshot(false);
        factureTaxService.prepareForPersistedFacture(facture);
        factureTotalsService.refreshPersistentTotals(facture);
        invoiceWorkflowSupport.refreshFactureNature(facture);

        invoiceWorkflowSupport.refreshEInvoiceSignature(facture, userId, "FACTURE_WORKFLOW");
        invoiceWriteService.writeInvoice(facture);
        return FactureMapper.toResponse(facture);
    }

    @Transactional
    public FactureResponse supprimerLigne(String factureId, int index, String userId) {
        Facture facture = factureRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException(t("invoice.not_found") + factureId));

        assertInvoiceEditable(facture);
        if (facture.getLignes() == null || index < 0 || index >= facture.getLignes().size()) {
            throw new NotFoundException("Ligne facture introuvable : index " + index);
        }

        facture.supprimerLigne(index);
        facture.setLegacyFinancialSnapshot(false);
        factureTaxService.prepareForPersistedFacture(facture);
        factureTotalsService.refreshPersistentTotals(facture);
        invoiceWorkflowSupport.refreshFactureNature(facture);

        invoiceWorkflowSupport.refreshEInvoiceSignature(facture, userId, "FACTURE_WORKFLOW");
        invoiceWriteService.writeInvoice(facture);
        return FactureMapper.toResponse(facture);
    }

    @Transactional
    public void supprimerFacture(String factureId, String userId) {
        Facture facture = factureRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException(t("invoice.not_found") + factureId));

        assertInvoiceEditable(facture);
        invoiceStockPort.applyCancellationStockSync(facture, userId);
        factureRepository.delete(facture);
        log.info("Facture {} supprimee par {}", factureId, userId);
    }

    @Transactional
    public FactureResponse enregistrerRetour(String factureId, RetourFactureRequest request, String userId) {
        return invoiceReturnService.enregistrerRetour(factureId, request, userId);
    }

    @Transactional
    public FactureResponse annulerRetour(String factureId, String retourId, String motif, String userId) {
        return invoiceReturnService.annulerRetour(factureId, retourId, motif, userId);
    }

    private void normalizeAndValidateCoreRequest(CreateFactureRequest request) {
        if (request == null) {
            throw new IllegalArgumentException(t("invoice.number_required"));
        }

        if (request.getTypeFacture() != null && !TypeFacture.ACHAT.equals(request.getTypeFacture())) {
            if (invoiceWorkflowSupport.hasText(request.getFournisseurId())) {
                throw new IllegalArgumentException("Fournisseur non autorise pour ce type de facture");
            }
        }

        normalizeAndValidateParty(request.getVendeur(), "vendeur");
        normalizeAndValidateParty(request.getAcheteur(), "acheteur");

        LocalDate dateEmission = request.getDateEmission();
        if (dateEmission != null && dateEmission.isAfter(LocalDate.now())) {
            throw new IllegalArgumentException(t("invoice.future_date"));
        }
    }

    private void normalizeAndValidateParty(FacturePartyRequest party, String label) {
        if (party == null) {
            return;
        }

        party.setNom(invoiceWorkflowSupport.trimToNull(party.getNom()));
        party.setAdresse(invoiceWorkflowSupport.trimToNull(party.getAdresse()));
        party.setMatriculeFiscal(invoiceWorkflowSupport.trimToNull(party.getMatriculeFiscal()));
        if (party.getCustomerId() != null && !invoiceWorkflowSupport.hasText(party.getMatriculeFiscal())) {
            return;
        }

        boolean hasAny = invoiceWorkflowSupport.hasText(party.getNom())
                || invoiceWorkflowSupport.hasText(party.getAdresse())
                || invoiceWorkflowSupport.hasText(party.getMatriculeFiscal());
        if (!hasAny) {
            return;
        }

        if (!invoiceWorkflowSupport.hasText(party.getNom())) {
            throw new IllegalArgumentException("Nom " + label + " obligatoire si identite fiscale renseignee");
        }

        if (!invoiceWorkflowSupport.hasText(party.getMatriculeFiscal())) {
            throw new IllegalArgumentException("Matricule fiscal " + label + " obligatoire si identite fiscale renseignee");
        }

        String normalizedMatricule = party.getMatriculeFiscal().toUpperCase();
        if (!MATRICULE_FISCAL_PATTERN.matcher(normalizedMatricule).matches()) {
            throw new IllegalArgumentException("Matricule fiscal " + label + " invalide");
        }
        party.setMatriculeFiscal(normalizedMatricule);
    }

    private void assertCreationTypeAllowed(TypeFacture typeFacture) {
        if (TypeFacture.PAIEMENT.equals(typeFacture)) {
            throw new IllegalArgumentException(t("invoice.type_required"));
        }
    }

    private void assertInvoiceEditable(Facture facture) {
        if (facture == null) {
            return;
        }

        FactureStatus status = facture.getStatut();
        if (FactureStatus.ANNULEE.equals(status)) {
            throw new ConflictException(t("invoice.cancelled"));
        }

        if (FactureStatus.VALIDEE.equals(status)) {
            throw new ConflictException(t("invoice.validated"));
        }

        if (FactureStatus.PAYEE.equals(status)
                || FactureStatus.PARTIELLEMENT_PAYEE.equals(status)
                || facture.hasPaiements()) {
            throw new ConflictException(t("invoice.already_paid"));
        }
    }

    private void validateRequestLignesForType(CreateFactureRequest request) {
        TypeFacture typeFacture = request.getTypeFacture();
        List<LigneFactureRequest> lignes = request.getLignes();

        if (TypeFacture.VENTE.equals(typeFacture)) {
            if (lignes == null || lignes.isEmpty()) {
                throw new IllegalArgumentException(t("invoice.requires_lines"));
            }

            for (int i = 0; i < lignes.size(); i++) {
                validateLigneRequestForVenteIfNeeded(typeFacture, lignes.get(i), i + 1);
            }
        }

        if (TypeFacture.ACHAT.equals(typeFacture) && lignes != null && !lignes.isEmpty()) {
            for (int i = 0; i < lignes.size(); i++) {
                LigneFactureRequest ligne = lignes.get(i);
                if (ligne != null && ligne.getProduitId() != null && !ligne.getProduitId().isBlank()) {
                    if (ligne.getUnite() == null || ligne.getUnite().isBlank()) {
                        throw new IllegalArgumentException("Unite obligatoire pour la ligne " + (i + 1) + " d'une facture d'achat liee au stock");
                    }
                }
            }
        }
    }

    private void validateLigneRequestForVenteIfNeeded(
            TypeFacture typeFacture,
            LigneFactureRequest ligne,
            int lineNumber
    ) {
        if (!TypeFacture.VENTE.equals(typeFacture)) {
            return;
        }

        if (ligne == null) {
            throw new IllegalArgumentException(t("invoice.line_product_required") + lineNumber + "");
        }

        boolean isServiceLine = ligne.getServiceId() != null && !ligne.getServiceId().isBlank();

        if (isServiceLine) {
            if (ligne.getQuantite() == null || ligne.getQuantite() <= 0d) {
                throw new IllegalArgumentException(t("invoice.line_qty_invalid") + lineNumber + "");
            }
            if (ligne.getNomProduit() == null || ligne.getNomProduit().isBlank()) {
                throw new IllegalArgumentException("Service line " + lineNumber + " requires a name");
            }
            return;
        }

        if (ligne.getProduitId() == null || ligne.getProduitId().isBlank()) {
            throw new IllegalArgumentException(t("invoice.line_product_required") + lineNumber + "");
        }

        if (ligne.getUnite() == null || ligne.getUnite().isBlank()) {
            throw new IllegalArgumentException(t("invoice.line_unit_required") + lineNumber + "");
        }

        if (ligne.getQuantite() == null || ligne.getQuantite() <= 0d) {
            throw new IllegalArgumentException(t("invoice.line_qty_invalid") + lineNumber + "");
        }
    }

    private void ensureNumeroFactureUnique(String numeroFacture, String currentFactureId) {
        String normalizedNumero = factureNumberingService.normalizeAndValidateProvidedNumber(numeroFacture);
        factureRepository.findByNumeroFactureIgnoreCase(normalizedNumero)
                .filter(existing -> currentFactureId == null || !existing.getId().equals(currentFactureId))
                .ifPresent(existing -> {
                    throw new ConflictException(t("invoice.number_exists") + normalizedNumero);
                });
    }

    private void recordDailySaleIfNeeded(Facture facture, String userId) {
        if (facture == null
                || !TypeFacture.VENTE.equals(facture.getType())
                || FactureStatus.EN_ATTENTE.equals(facture.getStatut())) {
            return;
        }
        dailySessionService.recordSale(userId, invoiceWorkflowSupport.safeAmount(facture.getMontantTTC()));
    }

    private void resolveAndSetSupplier(Facture facture, CreateFactureRequest request) {
        if (TypeFacture.ACHAT.equals(facture.getType())) {
            InvoiceSupplierResolver.ResolvedSupplier supplier =
                    invoiceSupplierResolver.resolveActive(request.getFournisseurId());
            facture.setFournisseurId(supplier.id());
            facture.setFournisseur(supplier.name());
        } else {
            facture.setFournisseurId(null);
            facture.setFournisseur(null);
        }
    }

    private void resolveAndSetSessionId(Facture facture, String userId, boolean creationEnAttente) {
        if (!TypeFacture.VENTE.equals(facture.getType())) {
            return;
        }
        if (currentUserProvider.hasRole("ADMIN")) {
            return;
        }

        var openSessionId = dailySessionService.findOpenSessionId(userId);
        if (openSessionId.isEmpty()
                && creationEnAttente
                && currentUserProvider.hasRole("AGENT")) {
            return;
        }
        if (openSessionId.isEmpty()) {
            throw new IllegalStateException(t("invoice.no_active_session"));
        }
        facture.setSessionId(openSessionId.get());
    }
}
